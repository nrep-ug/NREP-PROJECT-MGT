/**
 * Data owners: who may add/change humanitarian (refugee) and development
 * records (participant events and hubs).
 * GET: current owners + the project members who can be chosen
 * PUT: { context, userIds } (project owner/manager or admin)
 */
import { adminDatabases, adminTeams, DB_ID, ID, Query } from '@/lib/appwriteAdmin';
import { CC, ccHandler, HttpError, readBody, WRITE_ROLES } from '@/lib/cleanCooking/service';
import { participantValues } from '@/lib/cleanCooking/participantDomain';
import { getDataOwners } from '@/lib/cleanCooking/participants';

/** Project team members who can edit Clean Cooking data (the only valid owners). */
async function eligibleMembers(project) {
  if (!project.projectTeamId) return [];
  const result = await adminTeams.listMemberships(project.projectTeamId, [Query.limit(100)]);
  return result.memberships
    .filter((m) => (m.roles || []).some((r) => WRITE_ROLES.includes(r)))
    .map((m) => ({ userId: m.userId, name: (m.userName || m.userEmail || 'Unnamed').trim() }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export const GET = ccHandler('read', async ({ params, access }) => ({
  owners: await getDataOwners(params.projectId),
  members: await eligibleMembers(access.project),
  canManage: access.canManage,
}));

export const PUT = ccHandler('manage', async ({ request, context, params, access }) => {
  const body = await readBody(request);
  if (!participantValues('context').includes(body.context)) throw new HttpError(400, 'Choose humanitarian or development.', 'VALIDATION_ERROR');
  const members = await eligibleMembers(access.project);
  const allowed = new Set(members.map((m) => m.userId));
  const userIds = [...new Set(Array.isArray(body.userIds) ? body.userIds : [])];
  const stranger = userIds.find((id) => !allowed.has(id));
  if (stranger) throw new HttpError(400, 'Data owners must be project team members who can edit Clean Cooking data (Team Lead or above).', 'VALIDATION_ERROR');

  const existing = await adminDatabases.listDocuments(DB_ID, CC.DATA_OWNERS, [
    Query.equal('projectId', params.projectId), Query.equal('context', body.context), Query.limit(1),
  ]);
  const data = { userIds, updatedBy: context.accountId };
  if (existing.documents[0]) await adminDatabases.updateDocument(DB_ID, CC.DATA_OWNERS, existing.documents[0].$id, data);
  else await adminDatabases.createDocument(DB_ID, CC.DATA_OWNERS, ID.unique(), { projectId: params.projectId, context: body.context, ...data });
  return { owners: await getDataOwners(params.projectId) };
});
