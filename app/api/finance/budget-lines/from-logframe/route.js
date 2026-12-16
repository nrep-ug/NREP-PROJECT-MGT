/**
 * Finance budgets from the project's logframe (lib/logframe/financeSetup).
 * GET  ?projectId=…  → plan: which activities get a budget, which are skipped and why
 * POST { projectId, codes: [...], submit, assignedReviewerId } → create one batch
 * Only people who may prepare budgets for the project (Finance officers, project heads).
 */
import { handleFinanceRequest, readJson } from '@/lib/financeRoute';
import { createLogframeBudgets, planLogframeBudgets } from '@/lib/logframe/financeSetup';
import { notifyBudgetBatch } from '@/lib/notifications/service';

export async function GET(request) {
  return handleFinanceRequest(request, (context) => {
    const projectId = new URL(request.url).searchParams.get('projectId');
    return planLogframeBudgets(context, projectId);
  });
}

export async function POST(request) {
  return handleFinanceRequest(request, async (context) => {
    const body = await readJson(request);
    const result = await createLogframeBudgets(context, body.projectId, body);
    if (body.submit) await notifyBudgetBatch(context, { projectId: body.projectId, count: result.created.length, assignedReviewerId: body.assignedReviewerId });
    return result;
  });
}
