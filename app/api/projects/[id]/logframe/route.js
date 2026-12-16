/**
 * GET: the project's logframe (pathways → outcomes → outputs → activities,
 * indicators) with budgets, approved spending and statuses rolled up.
 */
import { loadLogframe, logframeHandler, logframeResponse, withActivities, withActuals, withEvents, withLineNotes } from '@/lib/logframe/service';
import { contributors } from '@/lib/projectActivities';

export const GET = logframeHandler('read', async ({ params, access }) => {
  const [logframe, team] = await Promise.all([
    loadLogframe(params.id)
      .then((lf) => withActivities(params.id, lf))
      .then((lf) => withEvents(params.id, lf))
      // Spending is only read for people who may see budgets.
      .then((lf) => (access.canViewBudget ? withActuals(params.id, lf).then((x) => withLineNotes(params.id, x)) : lf)),
    access.canWrite ? contributors(access.project) : [],
  ]);
  return logframeResponse(logframe, access, team);
});
