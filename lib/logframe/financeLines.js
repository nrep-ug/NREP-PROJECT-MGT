/**
 * Finds the Finance budget line of each logframe activity, for the Detailed
 * budget in Finance. Pure; tested in tests/logframeFinanceLines.test.cjs.
 *
 * A logframe activity is linked to a project activity (logframeItemId), and
 * that activity has at most one live Finance budget line (rejected ones
 * don't count). Older activities without the link are matched by code.
 */

function financeLinesByItem({ items = [], activities = [], budgetLines = [] }) {
  const activityByItem = new Map(activities.filter((a) => a.logframeItemId).map((a) => [a.logframeItemId, a]));
  const activityByCode = new Map(activities.filter((a) => a.activityCode).map((a) => [a.activityCode, a]));
  const lineByActivity = new Map();
  for (const line of budgetLines) {
    if (line.status === 'rejected' || !line.activityId) continue;
    lineByActivity.set(line.activityId, line);
  }
  const out = {};
  for (const item of items) {
    if (item.level !== 'activity') continue;
    const activity = activityByItem.get(item.$id) || activityByCode.get(item.code) || null;
    out[item.$id] = { activity, line: activity ? lineByActivity.get(activity.$id) || null : null };
  }
  return out;
}

module.exports = { financeLinesByItem };
