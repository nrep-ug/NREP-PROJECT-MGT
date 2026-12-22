/**
 * PATCH { publicMap: true | false } — show or hide one participant-log event
 * on the public map. Only the project's quality assurance person (the
 * "Publishes" tick on the Team tab) may do this; roles alone do not.
 * The event needs an official sub-county to be placed.
 */
import { adminDatabases, DB_ID } from '@/lib/appwriteAdmin';
import { CC, HttpError, getProjectDocument, participantHandler, readBody } from '@/lib/cleanCooking/service';
import { placeOf } from '@/lib/cleanCooking/adminUnits';
import { explainMissingLogframeColumn } from '@/lib/cleanCooking/participants';

export const PATCH = participantHandler('read', async ({ request, context, params, access }) => {
  if (!access.canPublish) throw new HttpError(403, 'Only the project\'s quality assurance person can publish events to the public map. They are ticked under “Publishes” on the Team tab.', 'FORBIDDEN');
  const existing = await getProjectDocument(CC.PARTICIPANT_EVENTS, params.eventId, params.projectId, 'Event');
  const publicMap = (await readBody(request)).publicMap === true;
  if (publicMap && !placeOf(existing.subcountyCode)) {
    throw new HttpError(400, 'Add the sub-county to this event first, so it can be placed on the map.', 'VALIDATION_ERROR');
  }
  const event = await adminDatabases.updateDocument(DB_ID, CC.PARTICIPANT_EVENTS, params.eventId, { publicMap, updatedBy: context.accountId })
    .catch((error) => { throw explainMissingLogframeColumn(error); });
  return { event: { $id: event.$id, publicMap: event.publicMap } };
}, { section: 'participants' });
