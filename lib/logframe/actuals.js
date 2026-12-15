/**
 * Actual spending per logframe activity, from Finance.
 *
 * Only approved payments (and approved adjustments) on approved budget lines
 * count: the same "approved spend" Finance shows (calculateBudgetPerformance).
 * A budget line belongs to a project activity; the project activity, or the
 * activity above it, is linked to a logframe activity (logframeItemId).
 * Spending that cannot be traced to a logframe activity is returned as
 * "unlinked" so totals can say how much is outside the logframe.
 *
 * A payment may also name the budget item it paid for (expense.budgetItem: the
 * budgetItemKey of a line of the activity's detailed budget, e.g. "Perdiem for
 * Associates").
 * byItemLine adds those up per item and line; whatever is left of the
 * activity's actual (payments with no item, adjustments) is "not assigned to
 * a line" on screen.
 */

const { calculateBudgetPerformance } = require('../financeDomain');
const { budgetItemKey } = require('./logframeDomain');

const round = (n) => Math.round(n * 100) / 100;

function actualsByItem({ activities = [], budgetLines = [], expenditures = [], reallocations = [], adjustments = [] }) {
  const byId = new Map(activities.map((a) => [a.$id, a]));
  const itemOf = (activityId) => {
    const seen = new Set();
    let current = byId.get(activityId);
    while (current && !seen.has(current.$id)) {
      if (current.logframeItemId) return current.logframeItemId;
      seen.add(current.$id);
      current = byId.get(current.parentActivityId);
    }
    return null;
  };

  const byItem = {};
  const unlinked = {};
  for (const line of calculateBudgetPerformance(budgetLines, expenditures, reallocations, adjustments, [])) {
    if (!line.approvedSpend) continue;
    const itemId = line.activityId ? itemOf(line.activityId) : null;
    const bucket = itemId ? (byItem[itemId] ||= {}) : unlinked;
    bucket[line.currency] = round((bucket[line.currency] || 0) + line.approvedSpend);
  }

  // Per budget item: approved payments on approved budget lines only, as above.
  const approvedLines = new Map(budgetLines.filter((l) => l.status === 'approved').map((l) => [l.$id, l]));
  const byItemLine = {};
  for (const expense of expenditures) {
    const line = approvedLines.get(expense.budgetLineId);
    if (expense.status !== 'approved' || !expense.budgetItem || !line?.activityId) continue;
    const itemId = itemOf(line.activityId);
    if (!itemId) continue;
    const bucket = ((byItemLine[itemId] ||= {})[expense.budgetItem] ||= {});
    bucket[line.currency] = round((bucket[line.currency] || 0) + Number(expense.amount || 0));
  }
  return { byItem, byItemLine, unlinked };
}

/** The budget items a payment can name: [{ key, label }], one per line wording. */
function budgetItemsOf(lines) {
  const byKey = new Map();
  for (const l of lines) {
    const key = budgetItemKey(l.detail);
    if (!byKey.has(key)) byKey.set(key, { key, label: l.detail });
  }
  return [...byKey.values()];
}

module.exports = { actualsByItem, budgetItemsOf };
