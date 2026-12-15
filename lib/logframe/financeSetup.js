/**
 * "Create Finance budgets from the logframe": one Finance budget line per
 * logframe activity that has its own budget, so Finance doesn't type them in.
 * Missing project activities are set up from the logframe first (a budget
 * line belongs to a project activity). Lines are created through Finance's
 * own createBudgetLine, so its permissions, one-per-activity rule, currency
 * and approval routing all apply: saved as drafts, or sent to the chosen
 * Budget Approver.
 *
 * The browser sends the codes in small batches (see LogframeBudgetSetup), so
 * one request never runs long behind the server's proxy.
 */
import { COLLECTIONS, Query } from '@/lib/appwriteAdmin';
import { HttpError } from '@/lib/serverAuth';
import { createBudgetLine, getProjectForContext, listAllDocuments } from '@/lib/financeService';
import { createActivities, loadLogframe } from './service';
import { parseBudgetLines } from './logframeDomain';
import { justificationFor, planFinanceBudgets } from './financePlan';

export const BATCH_SIZE = 8;

async function currentPlan(context, projectId) {
  const project = await getProjectForContext(context, projectId, { permission: 'budgetProposal' });
  const [{ items, notDeployed }, activities, budgetLines] = await Promise.all([
    loadLogframe(project.$id),
    listAllDocuments(COLLECTIONS.MILESTONES, [Query.equal('projectId', project.$id)]),
    listAllDocuments(COLLECTIONS.BUDGET_LINES, [Query.equal('projectId', project.$id)]),
  ]);
  if (notDeployed || !items.length) throw new HttpError(409, 'This project has no logframe yet. Import it first.', 'NO_LOGFRAME');
  const currency = project.budgetCurrency || null;
  return { project, items, currency, rows: planFinanceBudgets({ items, activities, budgetLines, currency }) };
}

/** What would be created and what is skipped (nothing is changed). */
export async function planLogframeBudgets(context, projectId) {
  const { currency, rows } = await currentPlan(context, projectId);
  return { currency, rows, batchSize: BATCH_SIZE };
}

/**
 * Create the Finance budgets for these logframe activity codes (one batch).
 * Rows that are no longer to be created (someone else made them meanwhile)
 * are reported as skipped, never duplicated.
 */
export async function createLogframeBudgets(context, projectId, { codes, submit = false, assignedReviewerId = null }) {
  if (!Array.isArray(codes) || !codes.length) throw new HttpError(400, 'Choose at least one activity.', 'VALIDATION_ERROR');
  if (codes.length > BATCH_SIZE) throw new HttpError(400, `Send at most ${BATCH_SIZE} activities at a time.`, 'VALIDATION_ERROR');
  const { project, items, rows } = await currentPlan(context, projectId);
  const wanted = new Set(codes.map(String));
  const todo = rows.filter((r) => wanted.has(r.code) && r.action === 'create');
  const skipped = rows.filter((r) => wanted.has(r.code) && r.action !== 'create').map((r) => ({ code: r.code, reason: r.reason }));

  // A budget line belongs to a project activity: set up the missing ones first.
  const missing = todo.filter((r) => r.needsActivity);
  if (missing.length) {
    await createActivities({ project, requests: missing.map((r) => ({ itemId: r.itemId })), accountId: context.accountId });
  }
  const activities = await listAllDocuments(COLLECTIONS.MILESTONES, [Query.equal('projectId', project.$id)]);
  const activityOf = new Map(activities.filter((a) => a.logframeItemId).map((a) => [a.logframeItemId, a.$id]));
  const itemOf = new Map(items.map((i) => [i.$id, i]));

  const created = [];
  const failed = [];
  for (const row of todo) {
    const activityId = activityOf.get(row.itemId);
    if (!activityId) { failed.push({ code: row.code, error: 'The project activity could not be set up.' }); continue; }
    const lines = parseBudgetLines(itemOf.get(row.itemId));
    try {
      await createBudgetLine(context, {
        projectId: project.$id,
        activityId,
        originalAmount: row.amount,
        proposalJustification: justificationFor(row),
        notes: lines.length ? `Budget lines: ${lines.map((l) => l.detail).join('; ')}`.slice(0, 1000) : '',
        submit: Boolean(submit),
        assignedReviewerId: submit ? assignedReviewerId : null,
      });
      created.push(row.code);
    } catch (error) {
      // A problem with the approver or the person's rights affects every row: stop.
      if (!created.length && [400, 403].includes(error?.status ?? error?.code)) throw error;
      failed.push({ code: row.code, error: error?.message || 'Could not be created.' });
    }
  }
  return { created, skipped, failed };
}
