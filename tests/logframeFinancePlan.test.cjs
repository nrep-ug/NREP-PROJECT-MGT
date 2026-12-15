const test = require('node:test');
const assert = require('node:assert/strict');
const { planFinanceBudgets, justificationFor, SKIP } = require('../lib/logframe/financePlan');

const items = [
  { $id: 'i3', code: '1.1.1.10', level: 'activity', title: 'Tenth', budgetAmount: 50, budgetCurrency: 'GBP' },
  { $id: 'i1', code: '1.1.1.1', level: 'activity', title: 'Tools', budgetAmount: 39516, budgetCurrency: 'GBP' },
  { $id: 'i2', code: '1.1.1.2', level: 'activity', title: 'Analysis' },
  { $id: 'i4', code: '1.1.1.3', level: 'activity', title: 'Euro one', budgetAmount: 10, budgetCurrency: 'EUR' },
  { $id: 'i5', code: '1.1.1.4', level: 'activity', title: 'Has one', budgetAmount: 10, budgetCurrency: 'GBP' },
  { $id: 'i6', code: '1.1.1.5', level: 'activity', title: 'Rejected before', budgetAmount: 20, budgetCurrency: 'GBP' },
  { $id: 'o', code: '1.1', level: 'outcome', title: 'Outcome', budgetAmount: 999, budgetCurrency: 'GBP' },
];
const activities = [{ $id: 'm5', logframeItemId: 'i5' }, { $id: 'm6', logframeItemId: 'i6' }, { $id: 'mx' }];
const budgetLines = [{ activityId: 'm5', status: 'approved' }, { activityId: 'm6', status: 'rejected' }];

test('every logframe activity with its own budget gets one Finance budget, in code order', () => {
  const rows = planFinanceBudgets({ items, activities, budgetLines, currency: 'GBP' });
  assert.deepEqual(rows.map((r) => [r.code, r.action]), [
    ['1.1.1.1', 'create'], ['1.1.1.2', 'skip'], ['1.1.1.3', 'skip'], ['1.1.1.4', 'skip'], ['1.1.1.5', 'create'], ['1.1.1.10', 'create'],
  ]);
  const byCode = Object.fromEntries(rows.map((r) => [r.code, r]));
  assert.equal(byCode['1.1.1.1'].needsActivity, true);
  assert.equal(byCode['1.1.1.5'].needsActivity, false);
  assert.equal(byCode['1.1.1.5'].activityId, 'm6');
  assert.equal(byCode['1.1.1.2'].reason, SKIP.noBudget);
  assert.match(byCode['1.1.1.3'].reason, /EUR/);
  assert.equal(byCode['1.1.1.4'].reason, SKIP.exists);
});

test('the justification names the logframe activity', () => {
  assert.equal(justificationFor({ code: '1.1.1.1', title: 'Tools' }), 'From the logframe, activity 1.1.1.1: Tools');
});
