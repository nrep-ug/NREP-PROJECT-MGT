/**
 * Actual spending per logframe activity, from Finance.
 *
 * Only approved payments (and approved adjustments) on approved budget lines
 * count: the same "approved spend" Finance shows (calculateBudgetPerformance).
 * A budget line belongs to a project activity; the project activity, or the
 * activity above it, is linked to a logframe activity (logframeItemId).
 * Spending that cannot be traced to a logframe activity is returned as
 * "unlinked" so totals can say how much is outside the logframe.
 */

const { calculateBudgetPerformance } = require('../financeDomain');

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
  return { byItem, unlinked };
}

module.exports = { actualsByItem };
