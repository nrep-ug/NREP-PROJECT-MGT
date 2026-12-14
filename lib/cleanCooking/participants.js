import { adminDatabases, COLLECTIONS, DB_ID, Query } from '@/lib/appwriteAdmin';
import { HttpError } from '@/lib/serverAuth';
import { namesOf } from '@/lib/projectActivities';
import { CC } from './service';
import { participantRights, ParticipantValidationError, validateParticipantEvent } from './participantDomain';

const CONTEXT_NAME = { humanitarian: 'humanitarian (refugee)', development: 'development' };

export const PARTICIPANT_EDITABLE_KEYS = [
  'source', 'engagementType', 'engagementOther', 'eventName', 'description', 'activityDate', 'startDate', 'endDate', 'activityId', 'district', 'venue',
  'context', 'responsiblePerson', 'total', 'male', 'female', 'age18to24', 'age25to35', 'age36plus',
  'ugandan', 'refugee', 'foreigner', 'maleRefugee', 'femaleRefugee', 'disabilityYes', 'ageSplitEstimated', 'isExhibition', 'exhibitionDays', 'notRecorded',
];

/** Form validation (strict), with failures turned into 400 responses. */
export function participantFields(body, { requireActivity = false } = {}) {
  try {
    return validateParticipantEvent(body, { strict: true, requireActivity }).record;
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
