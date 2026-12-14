/**
 * POST: create project activities from logframe activities.
 * Body: { items: [{ itemId, assignedTo: [accountId], startDate, dueDate }] }
 * Team Leads, managers and admins. Items that already have one are skipped.
 */
import { createActivities, logframeHandler, readBody } from '@/lib/logframe/service';

export const POST = logframeHandler('write', async ({ request, context, access }) => {
  const body = await readBody(request);
  return createActivities({ project: access.project, requests: body.items, accountId: context.accountId });
}, { status: 201 });
