import { adminDatabases, COLLECTIONS, DB_ID, Query } from '@/lib/appwriteAdmin';
import { LOGFRAME_COLLECTION_IDS } from '@/lib/logframe/schema.cjs';
import { HttpError } from '@/lib/serverAuth';
import { namesOf } from '@/lib/projectActivities';
import { CC } from './service';
import { participantRights, ParticipantValidationError, validateParticipantEvent } from './participantDomain';

const CONTEXT_NAME = { humanitarian: 'humanitarian (refugee)', development: 'development' };

export const PARTICIPANT_EDITABLE_KEYS = [
  'source', 'engagementType', 'engagementOther', 'eventName', 'description', 'activityDate', 'startDate', 'endDate', 'activityId', 'logframeCode', 'district', 'subcountyCode', 'placeOther', 'venue',
  'context', 'audience', 'responsiblePerson', 'total', 'male', 'female', 'age18to24', 'age25to35', 'age36plus',
  'ugandan', 'refugee', 'foreigner', 'maleRefugee', 'femaleRefugee', 'disabilityYes', 'ageSplitEstimated', 'isExhibition', 'exhibitionDays', 'notRecorded',
];

/** Form validation (strict), with failures turned into 400 responses. */
export function participantFields(body, { requireActivity = false, requirePlace = false } = {}) {
  try {
    const { record } = validateParticipantEvent(body, { strict: true, requireActivity, requirePlace });
    // Left out when empty, so saving works before these columns exist.
    for (const key of ['audience', 'subcountyCode', 'placeOther']) if (record[key] === null) delete record[key];
    return record;
  } catch (error) {
    if (error instanceof ParticipantValidationError) throw new HttpError(400, error.message, 'VALIDATION_ERROR');
    throw error;
  }
}

/** { humanitarian: [userId], development: [userId] } for a project. Missing table → no owners. */
export async function getDataOwners(projectId) {
  const owners = { humanitarian: [], development: [] };
  try {
    const result = await adminDatabases.listDocuments(DB_ID, CC.DATA_OWNERS, [Query.equal('projectId', projectId), Query.limit(10)]);
    for (const doc of result.documents) owners[doc.context] = doc.userIds || [];
  } catch (error) {
    if (error?.code !== 404) throw error;
  }
  return owners;
}

/**
 * Hubs: humanitarian / development records can be limited to named data owners.
 * Project managers (canManage) can always edit. No owners named → anyone
 * with write access can.
 */
export async function assertCanEditContext({ access, context, projectId }, recordContext) {
  if (access.canManage) return;
  const owners = (await getDataOwners(projectId))[recordContext] || [];
  if (owners.length && !owners.includes(context.accountId)) {
    throw new HttpError(403, `Only the ${CONTEXT_NAME[recordContext]} data owners can add or change these records.`, 'NOT_DATA_OWNER');
  }
}

/** The caller's rights on this project's participant log (see participantRights). */
export async function getParticipantRights({ access, context, projectId }) {
  return participantRights({ access, owners: await getDataOwners(projectId), accountId: context.accountId });
}

export function assertCanAddParticipants(rights, recordContext) {
  if (!rights.canAdd(recordContext)) {
    throw new HttpError(403, `Only the ${CONTEXT_NAME[recordContext]} data owners can add or change these records.`, 'NOT_DATA_OWNER');
  }
}

/** { accountId: 'First Last' } for the people who entered these events. */
export const enteredByNames = (events) => namesOf(events.map((e) => e.createdBy).filter((id) => id !== 'import'));

/**
 * An event linked by logframe code: the code must be an activity in this
 * project's logframe, and the event is linked to the project activity set up
 * from it (or to none, if it has not been set up yet).
 * Before the logframeCode column exists, a blank code is left out of the
 * write so saving keeps working; a code gets a clear "not set up" message.
 */
export async function linkLogframeActivity(projectId, fields, existing = null) {
  if (!fields.logframeCode) {
    if (!existing || !('logframeCode' in existing)) delete fields.logframeCode;
    return fields;
  }
  const found = await adminDatabases.listDocuments(DB_ID, LOGFRAME_COLLECTION_IDS.ITEMS, [
    Query.equal('projectId', projectId), Query.equal('code', fields.logframeCode), Query.limit(1),
  ]).catch((error) => { if (error?.code === 404) return { documents: [] }; throw error; });
  const item = found.documents[0];
  if (!item || item.level !== 'activity') {
    throw new HttpError(400, `${fields.logframeCode} is not an activity in this project's logframe.`, 'VALIDATION_ERROR');
  }
  const linked = await adminDatabases.listDocuments(DB_ID, COLLECTIONS.MILESTONES, [
    Query.equal('projectId', projectId), Query.equal('logframeItemId', item.$id), Query.limit(1),
  ]).catch((error) => { if (error?.code === 400) return { documents: [] }; throw error; });
  return { ...fields, activityId: linked.documents[0]?.$id || null };
}

/** Saving a logframe code before the column exists → a clear message. */
export function explainMissingLogframeColumn(error) {
  if (error?.code === 400 && /unknown attribute/i.test(error.message || '') && /logframeCode/i.test(error.message || '')) {
    return new HttpError(409, 'Linking events to logframe activities is not set up on the server yet. Ask an administrator to run npm run schema:clean-cooking -- --apply.', 'NOT_DEPLOYED');
  }
  if (error?.code === 400 && /unknown attribute/i.test(error.message || '') && /audience/i.test(error.message || '')) {
    return new HttpError(409, 'The Category field is not set up on the server yet. Leave Category empty for now, or ask an administrator to run npm run schema:clean-cooking -- --apply.', 'NOT_DEPLOYED');
  }
  if (error?.code === 400 && /unknown attribute/i.test(error.message || '') && /subcountyCode|placeOther|publicMap/i.test(error.message || '')) {
    return new HttpError(409, 'Sub-counties and the public map are not set up on the server yet. Ask an administrator to run npm run schema:clean-cooking -- --apply.', 'NOT_DEPLOYED');
  }
  return error;
}

/** The linked activity must be one of this project's activities. */
export async function assertActivityInProject(projectId, activityId) {
  if (!activityId) return;
  let activity = null;
  try {
    activity = await adminDatabases.getDocument(DB_ID, COLLECTIONS.MILESTONES, activityId);
  } catch (error) {
    if (error?.code !== 404) throw error;
  }
  if (!activity || activity.projectId !== projectId) {
    throw new HttpError(400, 'That activity is not part of this project.', 'VALIDATION_ERROR');
  }
}
