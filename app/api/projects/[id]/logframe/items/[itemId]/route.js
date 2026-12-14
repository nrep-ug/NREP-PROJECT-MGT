/** PATCH: change an item's status (Not started, On track, Delayed, …). */
import { logframeHandler, readBody, updateItemStatus } from '@/lib/logframe/service';

export const PATCH = logframeHandler('write', async ({ request, params, context }) => {
  const body = await readBody(request);
  const item = await updateItemStatus({ projectId: params.id, itemId: params.itemId, status: body.status, accountId: context.accountId });
  // Only what changed: the full item carries the budget.
  return { item: { $id: item.$id, status: item.status } };
});
