const test = require('node:test');
const assert = require('node:assert/strict');
const { actualsByItem } = require('../lib/logframe/actuals');
const { budgetLinesWithActuals, summarizeLogframe, withoutBudget } = require('../lib/logframe/logframeDomain');

const line = (id, activityId, currency = 'GBP', extra = {}) => ({ $id: id, activityId, currency, status: 'approved', originalAmount: 1000, ...extra });
const spend = (budgetLineId, amount, status = 'approved') => ({ budgetLineId, amount, status, currency: 'GBP' });

test('approved payments count towards the logframe activity their project activity is linked to', () => {
  const result = actualsByItem({
    activities: [
      { $id: 'a1', logframeItemId: 'item1' },
      { $id: 'a1child', parentActivityId: 'a1' },
      { $id: 'loose' },
    ],
    budgetLines: [line('L1', 'a1'), line('L2', 'a1child'), line('L3', 'loose'), line('L4', null), line('L5', 'a1', 'GBP', { status: 'draft' })],
    expenditures: [spend('L1', 100), spend('L1', 50, 'submitted'), spend('L2', 25.5), spend('L3', 70), spend('L4', 30), spend('L5', 999)],
  });
  assert.deepEqual(result.byItem, { item1: { GBP: 125.5 } });
  assert.deepEqual(result.unlinked, { GBP: 100 });
});

test('payments that name a budget item add up per line', () => {
  const result = actualsByItem({
    activities: [{ $id: 'a1', logframeItemId: 'item1' }],
    budgetLines: [line('L1', 'a1')],
    expenditures: [
      { ...spend('L1', 100), budgetItem: 'Perdiem' },
      { ...spend('L1', 40), budgetItem: 'Perdiem' },
      { ...spend('L1', 60), budgetItem: 'Tablets' },
      { ...spend('L1', 999, 'submitted'), budgetItem: 'Tablets' },
      spend('L1', 25),
    ],
  });
  assert.deepEqual(result.byItem, { item1: { GBP: 225 } });
  assert.deepEqual(result.byItemLine, { item1: { Perdiem: { GBP: 140 }, Tablets: { GBP: 60 } } });
});

test('each budget line has its own actual and variance; the rest is not assigned to a line', () => {
  const item = {
    budgetAmount: 1500, budgetCurrency: 'GBP',
    resources: 'Perdiem: GBP 1,000 (COA 55102)\nTablets: GBP 500 (COA 12406)',
    actualByCurrency: { GBP: 1300 }, lineActuals: { Perdiem: { GBP: 1100 }, Tablets: { GBP: 50 } },
  };
  const { lines, unassigned } = budgetLinesWithActuals(item);
  assert.deepEqual(lines.map((l) => [l.detail, l.total, l.actual, l.variance]), [['Perdiem', 1000, 1100, -100], ['Tablets', 500, 50, 450]]);
  assert.equal(unassigned, 150);
  assert.deepEqual(budgetLinesWithActuals({ budgetAmount: 5, budgetCurrency: 'GBP', resources: 'Facilitators' }), { lines: [], unassigned: 0 });
});

test('actuals roll up like budgets and variance is budget minus actual', () => {
  const items = [
    { $id: 'o', code: '1', level: 'outcome', title: 'O' },
    { $id: 'p', code: '1.1', parentCode: '1', level: 'output', title: 'P' },
    { $id: 'x', code: '1.1.1', parentCode: '1.1', level: 'activity', title: 'X', status: 'on_track', budgetAmount: 500, budgetCurrency: 'GBP', actualByCurrency: { GBP: 200 } },
    { $id: 'y', code: '1.1.2', parentCode: '1.1', level: 'activity', title: 'Y', status: 'not_started', budgetAmount: 300, budgetCurrency: 'GBP' },
  ];
  const { tree, totals } = summarizeLogframe(items);
  assert.deepEqual(tree[0].actualByCurrency, { GBP: 200 });
  assert.deepEqual(tree[0].varianceByCurrency, { GBP: 600 });
  assert.deepEqual(tree[0].children[0].children[1].varianceByCurrency, { GBP: 300 });
  assert.deepEqual(totals.actualByCurrency, { GBP: 200 });
  assert.deepEqual(totals.varianceByCurrency, { GBP: 600 });
});

test('spending in a currency with no budget shows as a negative variance', () => {
  const { tree } = summarizeLogframe([
    { $id: 'x', code: '1', level: 'activity', title: 'X', status: 'on_track', budgetAmount: 500, budgetCurrency: 'GBP', actualByCurrency: { UGX: 1000 } },
  ]);
  assert.deepEqual(tree[0].varianceByCurrency, { GBP: 500, UGX: -1000 });
});

test('people who may not see budgets do not get actuals either', () => {
  const out = withoutBudget({ code: '1', title: 'X', budgetAmount: 5, budgetCurrency: 'GBP', actualByCurrency: { GBP: 2 } });
  assert.equal(out.actualByCurrency, null);
});
