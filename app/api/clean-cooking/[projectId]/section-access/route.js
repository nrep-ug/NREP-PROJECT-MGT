/**
 * Which Clean Cooking sections each team member may open.
 * GET: team members, whether they have every section, their sections and
 *      whether they publish to the public map (quality assurance).
 * PUT { accountId, sections }: save one member's sections; 'publish' in the
 *      list is the quality-assurance tick. People with every section through
 *      their role can still be given (only) that tick.
 * Only people with every section themselves (admins, organisation managers,
 * the project's owner/manager/lead) may see or change this.
 */
import { adminDatabases, adminTeams, adminUsers, DB_ID, ID, Query } from '@/lib/appwriteAdmin';
import { CC, HttpError, PARTICIPANT_MODULES, ccHandler, readBody } from '@/lib/cleanCooking/service';
import { PUBLISH_KEY, canPublish, cleanSections, hasFullAccess, sectionsFor } from '@/lib/cleanCooking/sectionAccess';

const notThere = (error) => { if (error?.code === 404) return { documents: [] }; throw error; };

function requireFullAccess(access) {
  if (!access.fullAccess) throw new HttpError(403, 'Only admins and the project owner, manager or lead can assign Clean Cooking sections.', 'FORBIDDEN');
}

async function teamMembers(project) {
  if (!project.projectTeamId) return [];
  const result = await adminTeams.listMemberships(project.projectTeamId, [Query.limit(100)]);
  const members = result.memberships.filter((m) => !m.roles.every((r) => r === 'client_rep'));
  return Promise.all(members.map(async (m) => {
    const user = await adminUsers.get(m.userId).catch(() => null);
    const labels = user?.labels || [];
    const context = { isAdmin: labels.includes('admin'), isManager: labels.includes('manager') };
    return { accountId: m.userId, name: user?.name || m.userName || m.userEmail || 'Team member', roles: m.roles, fullAccess: hasFullAccess(context, m.roles) };
  }));
}

export const GET = ccHandler('read', async ({ params, access }) => {
  requireFullAccess(access);
  const members = await teamMembers(access.project);
  const ids = members.map((m) => m.accountId);
  const [records, entered] = await Promise.all([
    adminDatabases.listDocuments(DB_ID, CC.SECTION_ACCESS, [Query.equal('projectId', params.projectId), Query.limit(200)]).catch(notThere),
    ids.length
      ? adminDatabases.listDocuments(DB_ID, CC.PARTICIPANT_EVENTS, [Query.equal('projectId', params.projectId), Query.equal('createdBy', ids), Query.select(['createdBy']), Query.limit(1000)]).catch(notThere)
      : { documents: [] },
  ]);
  const enteredBy = new Set(entered.documents.map((e) => e.createdBy));
  return {
    members: members
      .map((m) => {
        const record = records.documents.find((r) => r.accountId === m.accountId) || null;
        return { ...m, saved: Boolean(record), sections: sectionsFor({ full: m.fullAccess, record, hasEntered: enteredBy.has(m.accountId) }), publishes: canPublish(record) };
      })
      .sort((a, b) => Number(b.fullAccess) - Number(a.fullAccess) || a.name.localeCompare(b.name)),
  };
}, { modules: PARTICIPANT_MODULES });

export const PUT = ccHandler('read', async ({ request, context, params, access }) => {
  requireFullAccess(access);
  const body = await readBody(request);
  const member = (await teamMembers(access.project)).find((m) => m.accountId === body.accountId);
  if (!member) throw new HttpError(400, 'That person is not on this project team.', 'VALIDATION_ERROR');
  // Full access already covers the sections; only the publish tick is theirs to change.
  const sections = member.fullAccess ? cleanSections(body.sections).filter((key) => key === PUBLISH_KEY) : cleanSections(body.sections);
  const existing = await adminDatabases.listDocuments(DB_ID, CC.SECTION_ACCESS, [
    Query.equal('projectId', params.projectId), Query.equal('accountId', member.accountId), Query.limit(1),
  ]).catch((error) => {
    if (error?.code === 404) throw new HttpError(409, 'Section access is not set up on the server yet. Ask an administrator to run npm run schema:clean-cooking -- --apply.', 'NOT_DEPLOYED');
    throw error;
  });
  const fields = { sections, updatedBy: context.accountId };
  const record = existing.documents[0]
    ? await adminDatabases.updateDocument(DB_ID, CC.SECTION_ACCESS, existing.documents[0].$id, fields)
    : await adminDatabases.createDocument(DB_ID, CC.SECTION_ACCESS, ID.unique(), { projectId: params.projectId, accountId: member.accountId, ...fields });
  return { accountId: member.accountId, sections: record.sections, publishes: canPublish(record) };
}, { modules: PARTICIPANT_MODULES });
