/**
 * Override: fund a budget from other approved budgets when it would take the
 * project over its total budget. Pure; tested in tests/budgetFunding.test.cjs.
 *
 * The preparer names the budgets that give money (only their unspent part)
 * and adds a comment; a Budget Approver approves it like any budget. On
 * approval the new budget keeps only what still fits under the project total
 * as its original amount, and the rest arrives as approved reallocations from
 * the named budgets. The project total never grows and no budget goes negative.
 */

const round = (n) => Math.round(Number(n) * 100) / 100;
// The plan is stored in a 1,000-character field.
const MAX_SOURCES = 4;
const LABEL_LENGTH = 40;
const COMMENT_LENGTH = 300;

class FundingError extends Error {
  constructor(message, code = 'FUNDING_PLAN_INVALID') {
    super(message);
    this.code = code;
  }
}

/** [{ budgetLineId, amount, label }] from an array or its JSON; same budget merged, blanks dropped. */
function parseFundingPlan(raw) {
  let list = raw;
  if (typeof raw === 'string') {
    try { list = raw.trim() ? JSON.parse(raw) : []; } catch { throw new FundingError('The funding plan could not be read.'); }
  }
  if (list == null) return [];
  // Stored form: { comment, sources: [...] }.
  if (!Array.isArray(list) && Array.isArray(list.sources)) list = list.sources;
  if (!Array.isArray(list)) throw new FundingError('The funding plan could not be read.');
  const byLine = new Map();
  const labels = new Map();
  for (const row of list) {
    const id = String(row?.budgetLineId || '').trim();
    const amount = round(row?.amount);
    if (!id && !(amount > 0)) continue;
    if (!id) throw new FundingError('Choose the budget each amount comes from.');
    if (!(amount > 0)) throw new FundingError('Each amount taken from another budget must be more than zero.');
    byLine.set(id, round((byLine.get(id) || 0) + amount));
    if (row.label) labels.set(id, String(row.label).slice(0, LABEL_LENGTH));
  }
  if (byLine.size > MAX_SOURCES) throw new FundingError(`Take the money from at most ${MAX_SOURCES} budgets.`);
  return [...byLine].map(([budgetLineId, amount]) => ({ budgetLineId, amount, ...(labels.has(budgetLineId) ? { label: labels.get(budgetLineId) } : {}) }));
}

/** The comment kept with a stored plan ({ comment, sources }). */
function fundingCommentOf(raw) {
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw || 'null') : raw;
    return value && !Array.isArray(value) ? String(value.comment || '') : '';
  } catch {
    return '';
  }
}

/** The stored form of a checked plan, within the 1,000-character field. */
function storeFundingPlan(plan, comment) {
  if (!plan.length) return null;
  const sources = plan.map((r) => ({ budgetLineId: r.budgetLineId, amount: r.amount, ...(r.label ? { label: String(r.label).slice(0, LABEL_LENGTH) } : {}) }));
  return JSON.stringify({ comment: String(comment || '').trim().slice(0, COMMENT_LENGTH), sources });
}

const fundedTotal = (plan) => round(plan.reduce((s, r) => s + r.amount, 0));

/**
 * How far approving this budget would take the project over its total (0 when
 * it fits, has no total, or its override covers it). lines = the project's
 * budgets; only approved ones other than this one count.
 */
function overTotalBy(line, lines, ceiling) {
  const total = round(ceiling);
  if (!(total > 0)) return 0;
  const others = lines.reduce((s, l) => s + (l.status === 'approved' && l.$id !== line.$id ? Number(l.originalAmount || 0) : 0), 0);
  let funded = 0;
  try { funded = fundedTotal(parseFundingPlan(line.fundingPlan)); } catch { funded = 0; }
  return Math.max(0, round(round(line.originalAmount) - funded + others - total));
}

/**
 * Check a plan when it is sent (shape only) or approved (with live balances).
 * requested: the budget asked for; plan: parseFundingPlan output;
 * sources: Map(budgetLineId → { status, available, label }) for the project;
 * targetLineId: the budget being funded; comment: the preparer's reason;
 * ceiling: the project total budget (0 = none); otherApprovedTotal: sum of the
 * original amounts of the project's other approved budgets.
 * Returns { funded, originalAmount }.
 */
function checkFundingPlan({ requested, plan, sources, targetLineId = null, comment, ceiling = 0, otherApprovedTotal = 0 }) {
  const asked = round(requested);
  if (!plan.length) return { funded: 0, originalAmount: asked };
  if (!String(comment || '').trim()) throw new FundingError('Add a comment saying why this budget is funded from other budgets.');
  const funded = fundedTotal(plan);
  if (funded > asked) throw new FundingError(`The amounts taken from other budgets (${funded.toLocaleString()}) are more than this budget (${asked.toLocaleString()}).`);
  for (const row of plan) {
    if (row.budgetLineId === targetLineId) throw new FundingError('A budget cannot fund itself.');
    const source = sources.get(row.budgetLineId);
    if (!source || source.status !== 'approved') throw new FundingError('Money can only come from approved budgets in this project.', 'SOURCE_BUDGET_NOT_APPROVED');
    if (source.available != null && row.amount > round(source.available)) {
      throw new FundingError(`${source.label || 'A source budget'} has only ${round(source.available).toLocaleString()} unspent.`, 'INSUFFICIENT_AVAILABLE_BUDGET');
    }
  }
  const originalAmount = round(asked - funded);
  const room = round(ceiling - otherApprovedTotal);
  if (ceiling > 0 && originalAmount > room) {
    const short = round(originalAmount - Math.max(room, 0));
    throw new FundingError(`This still takes the project over its total budget by ${short.toLocaleString()}. Take that much more from other budgets.`, 'PROJECT_BUDGET_EXCEEDED');
  }
  return { funded, originalAmount };
}

/** Reason prefix that ties an override money move to the payment it funds. */
const paymentOverridePrefix = (expenseId) => `Override for payment ${expenseId}: `;
const isPaymentOverride = (reallocation, expenseId) => String(reallocation?.reason || '').startsWith(paymentOverridePrefix(expenseId));

/** How much a payment is short of its budget line's unspent money (0 when it fits). */
const paymentShortfall = (amount, lineAvailable) => Math.max(0, round(round(amount) - round(Math.max(Number(lineAvailable) || 0, 0))));

module.exports = { paymentOverridePrefix, isPaymentOverride, paymentShortfall, overTotalBy, parseFundingPlan, checkFundingPlan, fundingCommentOf, storeFundingPlan, fundedTotal, FundingError, MAX_SOURCES, LABEL_LENGTH, COMMENT_LENGTH };
