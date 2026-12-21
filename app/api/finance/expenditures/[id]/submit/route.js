import { handleFinanceRequest, readJson } from '@/lib/financeRoute';
import { submitExpenditure } from '@/lib/financeService';
import { withFinanceNotice } from '@/lib/notifications/service';

export async function POST(request, { params }) {
  return handleFinanceRequest(request, async (context) => {
    const { id } = await params;
    const body = await readJson(request);
    return { expenditure: await withFinanceNotice(context, 'expenditure', submitExpenditure(context, id, body.evidenceMissingReason, body.assignedReviewerId, body.override || null)) };
  });
}
