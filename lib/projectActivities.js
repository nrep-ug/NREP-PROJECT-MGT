/** Server only: who is responsible for a project's activities. */
import { adminDatabases, adminTeams, COLLECTIONS, DB_ID, Query } from '@/lib/appwriteAdmin';
import { HttpError } from '@/lib/serverAuth';

/** Team roles that take part in the work (not viewers or client contacts). */
export const canContributeWith = (roles) => roles.some((r) => !['client_rep', 'viewer'].includes(r));

/** The project team members who can be made responsible: [{ userId, name }]. */
export async function contributors(project) {
  if (!project.projectTeamId) return [];
  const { memberships } = await adminTeams.listMemberships(project.projectTeamId, [Query.limit(100)]);
  return memberships
    .filter((m) => canContributeWith(m.roles || []))
    .map((m) => ({ userId: m.userId, name: (m.userName || m.userEmail || 'Unnamed').replace(/\s+/g, ' ').trim() }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** { accountId: 'First Last' } */
export async function namesOf(accountIds) {
  const ids = [...new Set(accountIds.filter(Boolean))];
  const names = {};
  for (let i = 0; i < ids.length; i += 100) {
    const { documents } = await adminDatabases.listDocuments(DB_ID, COLLECTIONS.USERS, [
      Query.equal('accountId', ids.slice(i, i + 100)), Query.limit(100),
    ]);
    for (const u of documents) names[u.accountId] = `${u.firstName || ''} ${u.lastName || ''}`.replace(/\s+/g, ' ').trim();
  }
  return names;
}

/** Check a list of account ids. People already on the activity may stay after leaving the team. */
export function cleanAssignees(value, team, current = []) {
  if (!Array.isArray(value)) throw new HttpError(400, 'Send the responsible people as a list.', 'VALIDATION_ERROR');
  const ids = [...new Set(value.map(String))];
  const allowed = new Set([...team.map((p) => p.userId), ...current]);
  if (ids.some((id) => !allowed.has(id))) throw new HttpError(400, 'Responsible people must be on the project team.', 'VALIDATION_ERROR');
  return ids;
}

/** Saving people or logframe links before the new columns exist. */
export function explainMissingColumn(error) {
  if (error?.code === 400 && /unknown attribute/i.test(error.message || '')) {
    return new HttpError(409, 'Responsible people are not set up on the server yet. Ask an administrator to run the logframe schema update.', 'NOT_DEPLOYED');
  }
  return error;
}
