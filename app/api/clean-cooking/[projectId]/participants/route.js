/**
 * Participant log for a project (one record per engagement event).
 * GET:  events (with who entered them and whether the caller can edit them) +
 *       dashboard summary + which contexts the caller can add to
 * POST: add an event (form validation is strict; the activity it delivered,
 *       by logframe code or project activity, is required)
 */
import { adminDatabases, DB_ID, ID, Query } from '@/lib/appwriteAdmin';
import { CC, participantHandler, listAll, readBody } from '@/lib/cleanCooking/service';
import { summarizeParticipantLog } from '@/lib/cleanCooking/participantDomain';
import { assertActivityInProject, assertCanAddParticipants, enteredByNames, explainMissingLogframeColumn, getParticipantRights, linkLogframeActivity, participantFields } from '@/lib/cleanCooking/participants';

export const GET = participantHandler('read', async ({ params, access, context }) => {
  let events;
  try {
    events = await listAll(CC.PARTICIPANT_EVENTS, [Query.equal('projectId', params.projectId)]);
  } catch (error) {
    // Table not created yet → empty log rather than an error.
    if (error?.code === 404) return { events: [], summary: summarizeParticipantLog([]), canAdd: {}, notDeployed: true };
    throw error;
  }
  events.sort((a, b) => b.activityDate.localeCompare(a.activityDate) || a.district.localeCompare(b.district));
  const [rights, names] = await Promise.all([
    getParticipantRights({ access, context, projectId: params.projectId }),
    enteredByNames(events),
  ]);
  return {
    events: events.map((e) => ({
      ...e,
      enteredBy: names[e.createdBy] || null,
      isMine: e.createdBy === context.accountId,
      canEdit: rights.canEdit(e),
    })),
    summary: summarizeParticipantLog(events),
    canAdd: { humanitarian: rights.canAdd('humanitarian'), development: rights.canAdd('development') },
  };
});

export const POST = participantHandler('contribute', async ({ request, context, params, access }) => {
  const fields = await linkLogframeActivity(params.projectId, participantFields(await readBody(request), { requireActivity: true }));
  assertCanAddParticipants(await getParticipantRights({ access, context, projectId: params.projectId }), fields.context);
  await assertActivityInProject(params.projectId, fields.activityId);
  const event = await adminDatabases.createDocument(DB_ID, CC.PARTICIPANT_EVENTS, ID.unique(), {
    projectId: params.projectId,
    ...fields,
    reviewStatus: 'ok',
    createdBy: context.accountId,
    updatedBy: context.accountId,
  }).catch((error) => { throw explainMissingLogframeColumn(error); });
  return { event };
}, { status: 201 });
