const test = require('node:test');
const assert = require('node:assert/strict');
const { parseFundingPlan, checkFundingPlan, fundingCommentOf, storeFundingPlan, overTotalBy, paymentOverridePrefix, isPaymentOverride, paymentShortfall } = require('../lib/budgetFunding');

// The demo project: total 20,000, approved 6,000 + 10,000 + 4,000.
const sources = new Map([
  ['a', { status: 'approved', available: 4000, label: '1.1.2 Field Assessment' }],
  ['b', { status: 'approved', available: 12000, label: '1.1.3 Technical Training' }],
  ['c', { status: 'approved', available: 4000, label: '1.2.1 Monitoring Visit' }],
  ['d', { status: 'submitted', available: null, label: 'Waiting budget' }],
]);
const base = { requested: 8000, sources, targetLineId: 'new', comment: 'Stakeholder meetings moved forward', ceiling: 20000, otherApprovedTotal: 20000 };

test('a plan reads from JSON, merges the same budget and drops empty rows', () => {
  assert.deepEqual(parseFundingPlan('[{"budgetLineId":"a","amount":1000},{"budgetLineId":"a","amount":500.5},{"budgetLineId":"","amount":""}]'), [{ budgetLineId: 'a', amount: 1500.5 }]);
  assert.deepEqual(parseFundingPlan(''), []);
  assert.deepEqual(parseFundingPlan(null), []);
  assert.throws(() => parseFundingPlan('[{"budgetLineId":"a","amount":0}]'), /more than zero/);
  assert.throws(() => parseFundingPlan('[{"amount":10}]'), /Choose the budget/);
  assert.equal(parseFundingPlan([{ budgetLineId: 'a', amount: 1, label: '1.1.2 Field Assessment' }])[0].label, '1.1.2 Field Assessment');
  assert.throws(() => parseFundingPlan([1, 2, 3, 4, 5].map((n) => ({ budgetLineId: `l${n}`, amount: 1 }))), /at most 4/);
});

test('the 8,000 fully funded from other budgets fits: original 0, project stays at 20,000', () => {
  const out = checkFundingPlan({ ...base, plan: [{ budgetLineId: 'b', amount: 6000 }, { budgetLineId: 'c', amount: 2000 }] });
  assert.deepEqual(out, { funded: 8000, originalAmount: 0 });
});

test('not enough moved: says how much more is needed', () => {
  assert.throws(
    () => checkFundingPlan({ ...base, plan: [{ budgetLineId: 'b', amount: 5000 }] }),
    (e) => e.code === 'PROJECT_BUDGET_EXCEEDED' && /by 3,000/.test(e.message),
  );
});

test('part of a budget can still fit under the total', () => {
  const out = checkFundingPlan({ ...base, otherApprovedTotal: 17000, plan: [{ budgetLineId: 'b', amount: 5000 }] });
  assert.deepEqual(out, { funded: 5000, originalAmount: 3000 });
});

test('no budget gives more than it has unspent, and only approved budgets give', () => {
  assert.throws(() => checkFundingPlan({ ...base, plan: [{ budgetLineId: 'a', amount: 4500 }, { budgetLineId: 'b', amount: 3500 }] }), /Field Assessment has only 4,000 unspent/);
  assert.throws(() => checkFundingPlan({ ...base, plan: [{ budgetLineId: 'd', amount: 8000 }] }), /approved budgets/);
  assert.throws(() => checkFundingPlan({ ...base, plan: [{ budgetLineId: 'zz', amount: 8000 }] }), /approved budgets/);
});

test('a comment is required, a budget cannot fund itself, and no more than asked', () => {
  assert.throws(() => checkFundingPlan({ ...base, comment: ' ', plan: [{ budgetLineId: 'b', amount: 8000 }] }), /comment/);
  assert.throws(() => checkFundingPlan({ ...base, targetLineId: 'b', plan: [{ budgetLineId: 'b', amount: 8000 }] }), /fund itself/);
  assert.throws(() => checkFundingPlan({ ...base, plan: [{ budgetLineId: 'b', amount: 9000 }] }), /more than this budget/);
});

test('without a plan nothing changes: the usual project-total check applies elsewhere', () => {
  assert.deepEqual(checkFundingPlan({ ...base, plan: [] }), { funded: 0, originalAmount: 8000 });
});

test('the plan and its comment are stored together within 1,000 characters', () => {
  const plan = [1, 2, 3, 4].map((n) => ({ budgetLineId: '6a9c572e00281a8562f' + n, amount: 123456.78, label: 'x'.repeat(80) }));
  const stored = storeFundingPlan(plan, 'y'.repeat(900));
  assert.ok(stored.length <= 1000, `stored length ${stored.length}`);
  assert.equal(fundingCommentOf(stored).length, 300);
  assert.deepEqual(parseFundingPlan(stored).map((r) => r.amount), [123456.78, 123456.78, 123456.78, 123456.78]);
  assert.equal(storeFundingPlan([], 'c'), null);
  assert.equal(fundingCommentOf(null), '');
});

test('overTotalBy: how far a waiting budget would take the project over its total', () => {
  const lines = [
    { $id: 'A', status: 'approved', originalAmount: 6000 },
    { $id: 'B', status: 'approved', originalAmount: 10000 },
    { $id: 'C', status: 'approved', originalAmount: 4000 },
    { $id: 'D', status: 'submitted', originalAmount: 8000 },
  ];
  assert.equal(overTotalBy(lines[3], lines, 20000), 8000);
  // An override that covers it brings it back inside the total.
  const funded = { ...lines[3], fundingPlan: storeFundingPlan([{ budgetLineId: 'B', amount: 8000 }], 'why') };
  assert.equal(overTotalBy(funded, lines, 20000), 0);
  assert.equal(overTotalBy(lines[3], lines, 30000), 0);
  assert.equal(overTotalBy(lines[3], lines, 0), 0, 'no project total set: nothing to check');
  // Its own approved amount is not counted twice.
  assert.equal(overTotalBy(lines[1], lines, 20000), 0);
});

test('payment override: shortfall and the moves tied to one payment', () => {
  assert.equal(paymentShortfall(7000, 5000), 2000);
  assert.equal(paymentShortfall(4000, 5000), 0);
  assert.equal(paymentShortfall(500, -300), 500, 'an overspent line has nothing left to give');
  const move = { reason: paymentOverridePrefix('exp1') + 'receipt total was higher' };
  assert.ok(isPaymentOverride(move, 'exp1'));
  assert.ok(!isPaymentOverride(move, 'exp2'));
  assert.ok(!isPaymentOverride({ reason: 'Override: funds 1.1.1' }, 'exp1'));
});
