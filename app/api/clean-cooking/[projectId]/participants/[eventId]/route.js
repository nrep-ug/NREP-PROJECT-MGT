/**
 * PATCH:  update an event. The merged record is re-validated in full, so
 *         saving a flagged (imported) record requires fixing its numbers;
 *         a successful save marks it checked. Events entered in the app
 *         (and any already linked) must keep a project activity; imported
 *         history may stay unlinked.
 * DELETE: delete an event (project owner/manager or admin)
 */
import { adminDatabases, DB_ID } from '@/lib/appwriteAdmin';
import { CC, ccHandler, getProjectDocument, readBody } from '@/lib/cleanCooking/service';
import { assertActivityInProject, assertCanEditContext, PARTICIPANT_EDITABLE_KEYS, participantFields } from '@/lib/cleanCooking/participants';

export const PATCH = ccHandler('write', async ({ request, context, params, access }) => {
  const existing = await getProjectDocument(CC.PARTICIPANT_EVENTS, params.eventId, params.projectId, 'Event');
  const body = await readBody(request);
  const merged = {};
  for (const key of PARTICIPANT_EDITABLE_KEYS) merged[key] = body[key] !== undefined ? body[key] : existing[key];
  const fields = participantFields(merged, { requireActivity: Boolean(existing.activityId) || !existing.importKey });
  const scope = { access, context, projectId: params.projectId };
  await assertCanEditContext(scope, existing.context || 'development');
  if (fields.context !== existing.context) await assertCanEditContext(scope, fields.context);
  if (fields.activityId !== existing.activityId) await assertActivityInProject(params.projectId, fields.activityId);
  const event = await adminDatabases.updateDocument(DB_ID, CC.PARTICIPANT_EVENTS, params.eventId, {
    ...fields,
    reviewStatus: 'ok',
    reviewNotes: null,
    updatedBy: context.accountId,
  });
  return { event };
});

export const DELETE = ccHandler('manage', async ({ params }) => {
  await getProjectDocument(CC.PARTICIPANT_EVENTS, params.eventId, params.projectId, 'Event');
  await adminDatabases.deleteDocument(DB_ID, CC.PARTICIPANT_EVENTS, params.eventId);
  return { success: true };
});
