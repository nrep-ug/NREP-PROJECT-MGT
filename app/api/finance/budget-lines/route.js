import { handleFinanceRequest, readJson } from '@/lib/financeRoute';
import { createBudgetLine, listBudgetLines } from '@/lib/financeService';
import { withFinanceNotice } from '@/lib/notifications/service';

export async function GET(request) {
  return handleFinanceRequest(request, (context) => {
    const { searchParams } = new URL(request.url);
    return listBudgetLines(context, {
      projectId: searchParams.get('projectId'),
      status: searchParams.get('status'),
    }).then((budgetLines) => ({ budgetLines, total: budgetLines.length }));
  });
}

export async function POST(request) {
  return handleFinanceRequest(request, async (context) => ({
    budgetLine: await withFinanceNotice(context, 'budgetLine', createBudgetLine(context, await readJson(request))),
  }), { status: 201 });
}
