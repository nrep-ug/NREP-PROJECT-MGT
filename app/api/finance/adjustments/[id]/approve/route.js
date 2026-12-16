import { handleFinanceRequest, readJson } from '@/lib/financeRoute';
import { reviewFinanceRecord } from '@/lib/financeService';
import { withFinanceNotice } from '@/lib/notifications/service';

export async function POST(request, { params }) {
  return handleFinanceRequest(request, async (context) => {
    const { id } = await params;
    const { action, comment, comments } = await readJson(request);
    return { adjustment: await withFinanceNotice(context, 'adjustment', reviewFinanceRecord(context, 'adjustment', id, action, comment || comments)) };
  });
}
