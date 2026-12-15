/**
 * Finance budgets from the project's logframe (lib/logframe/financeSetup).
 * GET  ?projectId=…  → plan: which activities get a budget, which are skipped and why
 * POST { projectId, codes: [...], submit, assignedReviewerId } → create one batch
 * Only people who may prepare budgets for the project (Finance officers, project heads).
 */
import { handleFinanceRequest, readJson } from '@/lib/financeRoute';
import { createLogframeBudgets, planLogframeBudgets } from '@/lib/logframe/financeSetup';

export async function GET(request) {
  return handleFinanceRequest(request, (context) => {
    const projectId = new URL(request.url).searchParams.get('projectId');
    return planLogframeBudgets(context, projectId);
  });
}

export async function POST(request) {
  return handleFinanceRequest(request, async (context) => {
    const body = await readJson(request);
    return createLogframeBudgets(context, body.projectId, body);
  });
}
