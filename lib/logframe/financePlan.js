/**
 * Which logframe activities get a Finance budget line, and why others don't.
 * Pure; tested in tests/logframeFinancePlan.test.cjs. Used by
 * lib/logframe/financeSetup.js ("Create Finance budgets from the logframe").
 *
 * One Finance budget line per activity (Finance refuses a second one unless
 * the first was rejected), in the project's currency, for the activity's own
 * budget. Activities whose money is held on another activity are skipped.
 */

const { compareCodes } = require('./logframeDomain');

const SKIP = {
  noBudget: 'No budget of its own (often held on another activity)',
  exists: 'Already has a Finance budget',
};

function planFinanceBudgets({ items = [], activities = [], budgetLines = [], currency }) {
  const activityOf = new Map(activities.filter((a) => a.logframeItemId).map((a) => [a.logframeItemId, a]));
  const active = new Set(budgetLines.filter((l) => l.status !== 'rejected').map((l) => l.activityId).filter(Boolean));
  return items
    .filter((i) => i.level === 'activity')
    .sort((a, b) => compareCodes(a.code, b.code))
    .map((item) => {
      const activity = activityOf.get(item.$id) || null;
      const row = { itemId: item.$id, code: item.code, title: item.title, amount: item.budgetAmount || 0, currency: item.budgetCurrency || null, activityId: activity?.$id || null };
      if (!item.budgetAmount) return { ...row, action: 'skip', reason: SKIP.noBudget };
      if (item.budgetCurrency !== currency) return { ...row, action: 'skip', reason: `Budget is in ${item.budgetCurrency}; this project's Finance budgets are in ${currency}` };
      if (activity && active.has(activity.$id)) return { ...row, action: 'skip', reason: SKIP.exists };
      return { ...row, action: 'create', needsActivity: !activity };
    });
}

/** "From the logframe, activity 1.1.1.1: Developing data collection tools" (Finance justification). */
const justificationFor = (row) => `From the logframe, activity ${row.code}: ${row.title}`.slice(0, 2000);

module.exports = { planFinanceBudgets, justificationFor, SKIP };
