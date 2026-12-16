/**
 * The signed-in person's in-app notifications (the bell in the top bar).
 * GET → { ready, unread, items }   PATCH { ids } | { all: true } → mark read.
 */
import { handleFinanceRequest, readJson } from '@/lib/financeRoute';
import { listMyNotifications, markMyNotificationsRead } from '@/lib/notifications/service';

export async function GET(request) {
  return handleFinanceRequest(request, (context) => listMyNotifications(context));
}

export async function PATCH(request) {
  return handleFinanceRequest(request, async (context) => markMyNotificationsRead(context, await readJson(request)));
}
