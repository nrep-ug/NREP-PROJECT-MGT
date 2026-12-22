/**
 * PATCH:  update an event. The merged record is re-validated in full, so
 *         saving a flagged (imported) record requires fixing its numbers;
 *         a successful save marks it checked. Events entered in the app
 *         (and any already linked) must keep a project activity; imported
 *         history may stay unlinked. Team members may change their own
 *         entries; Team Leads, data owners and managers may change others'.
 * DELETE: delete an event (project owner/manager or admin)
 */
import { adminDatabases, DB_ID } from '@/lib/appwriteAdmin';
import { CC, participantHandler, getProjectDocument, HttpError, readBody } from '@/lib/cleanCooking/service';
import { assertActivityInProject, assertCanAddParticipants, explainMissingLogframeColumn, getParticipantRights, linkLogframeActivity, PARTICIPANT_EDITABLE_KEYS, participantFields } from '@/lib/cleanCooking/participants';

export const PATCH = participantHandler('contribute', async ({ request, context, params, access }) => {
  const existing = await getProjectDocument(CC.PARTICIPANT_EVENTS, params.eventId, params.projectId, 'Event');
  const rights = await getParticipantRights({ access, context, projectId: params.projectId });
  if (!rights.canEdit(existing)) throw new HttpError(403, 'You can change only the events you entered. Ask a Team Lead or data owner to change this one.', 'FORBIDDEN');
  const body = await readBody(request);
  const merged = {};
  for (const key of PARTICIPANT_EDITABLE_KEYS) merged[key] = body[key] !== undefined ? body[key] : existing[key];
  const fields = await linkLogframeActivity(
    params.projectId,
    participantFields(merged, { requireActivity: Boolean(existing.activityId || existing.logframeCode) || !existing.importKey }),
    existing
  );
  // Category or place cleared on an event that had one.
  for (const key of ['audience', 'subcountyCode', 'placeOther']) if (fields[key] === undefined && existing[key]) fields[key] = null;
  // Without an official sub-county it can't be placed, so it leaves the public map.
  // A change by anyone but quality assurance also takes it off until it is checked again.
  if (existing.publicMap && (!fields.subcountyCode || !access.canPublish)) fields.publicMap = false;
  if (fields.context !== existing.context) assertCanAddParticipants(rights, fields.context);
  if (fields.activityId !== existing.activityId) await assertActivityInProject(params.projectId, fields.activityId);
  const event = await adminDatabases.updateDocument(DB_ID, CC.PARTICIPANT_EVENTS, params.eventId, {
    ...fields,
    reviewStatus: 'ok',
    reviewNotes: null,
    updatedBy: context.accountId,
  }).catch((error) => { throw explainMissingLogframeColumn(error); });
  return { event };
}, { section: 'participants' });

export const DELETE = participantHandler('manage', async ({ params }) => {
  await getProjectDocument(CC.PARTICIPANT_EVENTS, params.eventId, params.projectId, 'Event');
  await adminDatabases.deleteDocument(DB_ID, CC.PARTICIPANT_EVENTS, params.eventId);
  return { success: true };
}, { section: 'participants' });
