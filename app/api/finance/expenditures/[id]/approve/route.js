import { handleFinanceRequest, readJson } from '@/lib/financeRoute';
import { reviewFinanceRecord } from '@/lib/financeService';
import { withFinanceNotice } from '@/lib/notifications/service';

export async function POST(request, { params }) {
  return handleFinanceRequest(request, async (context) => {
    const { id } = await params;
    const { action, comment, comments } = await readJson(request);
    return { expenditure: await withFinanceNotice(context, 'expenditure', reviewFinanceRecord(context, 'expenditure', id, action, comment || comments)) };
  });
}
