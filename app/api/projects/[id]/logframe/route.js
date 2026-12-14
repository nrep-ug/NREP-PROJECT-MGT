/**
 * GET: the project's logframe (pathways → outcomes → outputs → activities,
 * indicators) with budgets and statuses rolled up.
 */
import { loadLogframe, logframeHandler, logframeResponse, withActivities } from '@/lib/logframe/service';
import { contributors } from '@/lib/projectActivities';

export const GET = logframeHandler('read', async ({ params, access }) => {
  const [logframe, team] = await Promise.all([
    loadLogframe(params.id).then((lf) => withActivities(params.id, lf)),
    access.canWrite ? contributors(access.project) : [],
  ]);
  return logframeResponse(logframe, access, team);
});
