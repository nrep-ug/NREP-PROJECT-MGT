import { handleFinanceRequest, readJson } from '@/lib/financeRoute';
import { updateBudgetLine } from '@/lib/financeService';
import { withFinanceNotice } from '@/lib/notifications/service';

export async function PATCH(request, { params }) {
  return handleFinanceRequest(request, async (context) => {
    const { id } = await params;
    return { budgetLine: await withFinanceNotice(context, 'budgetLine', updateBudgetLine(context, id, await readJson(request))) };
  });
}
