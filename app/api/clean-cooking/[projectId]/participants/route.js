/**
 * Participant log for a project (one record per engagement event).
 * GET:  events (with who entered them and whether the caller can edit them) +
 *       dashboard summary + which contexts the caller can add to. People
 *       without the Participant log section get the events cut down to the
 *       numbers the dashboard charts need (no names, venues or notes).
 * POST: add an event (form validation is strict; the activity it delivered,
 *       by logframe code or project activity, is required)
 */
import { adminDatabases, DB_ID, ID, Query } from '@/lib/appwriteAdmin';
import { CC, participantHandler, listAll, readBody } from '@/lib/cleanCooking/service';
import { summarizeParticipantLog } from '@/lib/cleanCooking/participantDomain';
import { canUseSection, dashboardEvent } from '@/lib/cleanCooking/sectionAccess';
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
  if (!canUseSection(access.sections, 'participants')) {
    return { events: events.map(dashboardEvent), summary: summarizeParticipantLog(events), canAdd: {}, dashboardOnly: true };
  }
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
  const fields = await linkLogframeActivity(params.projectId, participantFields(await readBody(request), { requireActivity: true, requirePlace: true }));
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
}, { status: 201, section: 'participants' });
