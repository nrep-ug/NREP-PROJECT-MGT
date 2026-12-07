/**
 * Participant log for a project (one record per engagement event).
 * GET:  events + dashboard summary + whether the caller can edit each context
 * POST: add an event (form validation is strict; the project activity it
 *       delivered is required)
 */
import { adminDatabases, DB_ID, ID, Query } from '@/lib/appwriteAdmin';
import { CC, ccHandler, listAll, readBody } from '@/lib/cleanCooking/service';
import { summarizeParticipantLog } from '@/lib/cleanCooking/participantDomain';
import { assertActivityInProject, assertCanEditContext, getDataOwners, participantFields } from '@/lib/cleanCooking/participants';

export const GET = ccHandler('read', async ({ params, access, context }) => {
  let events;
  try {
    events = await listAll(CC.PARTICIPANT_EVENTS, [Query.equal('projectId', params.projectId)]);
  } catch (error) {
    // Table not created yet → empty log rather than an error.
    if (error?.code === 404) return { events: [], summary: summarizeParticipantLog([]), canEdit: {}, notDeployed: true };
    throw error;
  }
  events.sort((a, b) => b.activityDate.localeCompare(a.activityDate) || a.district.localeCompare(b.district));
  const owners = await getDataOwners(params.projectId);
  const may = (ctx) => access.canWrite && (access.canManage || !owners[ctx].length || owners[ctx].includes(context.accountId));
  return {
    events,
    summary: summarizeParticipantLog(events),
    canEdit: { humanitarian: may('humanitarian'), development: may('development') },
  };
});

export const POST = ccHandler('write', async ({ request, context, params, access }) => {
  const fields = participantFields(await readBody(request), { requireActivity: true });
  await assertCanEditContext({ access, context, projectId: params.projectId }, fields.context);
  await assertActivityInProject(params.projectId, fields.activityId);
  const event = await adminDatabases.createDocument(DB_ID, CC.PARTICIPANT_EVENTS, ID.unique(), {
    projectId: params.projectId,
    ...fields,
    reviewStatus: 'ok',
    createdBy: context.accountId,
    updatedBy: context.accountId,
  });
  return { event };
}, { status: 201 });
