/**
 * Data owners: who may add/change humanitarian (refugee) and development
 * records (participant events and hubs).
 * GET: current owners + the project members who can be chosen
 * PUT: { context, userIds } (project owner/manager or admin)
 */
import { adminDatabases, DB_ID, ID, Query } from '@/lib/appwriteAdmin';
import { CC, participantHandler, HttpError, readBody } from '@/lib/cleanCooking/service';
import { participantValues } from '@/lib/cleanCooking/participantDomain';
import { contributors } from '@/lib/projectActivities';
import { getDataOwners } from '@/lib/cleanCooking/participants';

export const GET = participantHandler('read', async ({ params, access }) => ({
  owners: await getDataOwners(params.projectId),
  members: await contributors(access.project),
  canManage: access.canManage,
}), { section: 'participants' });

export const PUT = participantHandler('manage', async ({ request, context, params, access }) => {
  const body = await readBody(request);
  if (!participantValues('context').includes(body.context)) throw new HttpError(400, 'Choose humanitarian or development.', 'VALIDATION_ERROR');
  const members = await contributors(access.project);
  const allowed = new Set(members.map((m) => m.userId));
  const userIds = [...new Set(Array.isArray(body.userIds) ? body.userIds : [])];
  const stranger = userIds.find((id) => !allowed.has(id));
  if (stranger) throw new HttpError(400, 'Data owners must be on the project team.', 'VALIDATION_ERROR');

  const existing = await adminDatabases.listDocuments(DB_ID, CC.DATA_OWNERS, [
    Query.equal('projectId', params.projectId), Query.equal('context', body.context), Query.limit(1),
  ]);
  const data = { userIds, updatedBy: context.accountId };
  if (existing.documents[0]) await adminDatabases.updateDocument(DB_ID, CC.DATA_OWNERS, existing.documents[0].$id, data);
  else await adminDatabases.createDocument(DB_ID, CC.DATA_OWNERS, ID.unique(), { projectId: params.projectId, context: body.context, ...data });
  return { owners: await getDataOwners(params.projectId) };
}, { section: 'participants' });
