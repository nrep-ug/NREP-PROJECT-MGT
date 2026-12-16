import { handleFinanceRequest, readJson } from '@/lib/financeRoute';
import { validateBudgetProposal } from '@/lib/financeService';
import { withFinanceNotice } from '@/lib/notifications/service';

export async function POST(request, { params }) {
  return handleFinanceRequest(request, async (context) => {
    const { id } = await params;
    const { action, comment, comments } = await readJson(request);
    return {
      budgetLine: await withFinanceNotice(context, 'budgetLine', validateBudgetProposal(context, id, action, comment || comments)),
    };
  });
}
