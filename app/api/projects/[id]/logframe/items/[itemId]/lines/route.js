/**
 * PUT { key, status, comment }: the status and comment of one budget line of
 * an activity, on the Finance › Detailed budget page. For people who may see
 * the budget and edit the logframe.
 */
import { HttpError, logframeHandler, readBody, saveLineNote } from '@/lib/logframe/service';

export const PUT = logframeHandler('write', async ({ request, params, context, access }) => {
  if (!access.canViewBudget) throw new HttpError(403, 'Only people who may see the budget can comment on it.', 'FORBIDDEN');
  const body = await readBody(request);
  const note = await saveLineNote({ projectId: params.id, itemId: params.itemId, body, context });
  return { note };
});
