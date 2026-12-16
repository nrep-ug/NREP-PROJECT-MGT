const test = require('node:test');
const assert = require('node:assert/strict');
const { financeNotifications, batchBudgetNotification } = require('../lib/notifications/financeMessages');

const approvers = [
  { accountId: 'approverA', canReviewRecords: true, canApproveBudgets: true },
  { accountId: 'approverB', canReviewRecords: true, canApproveBudgets: true },
  { accountId: 'reviewer', canReviewRecords: true, canApproveBudgets: false },
];
const budget = { $id: 'b1', projectId: 'p1', activityCode: '1.1.1.1', activityName: 'Data tools', createdBy: 'officer' };

test('a record sent to a named approver tells only that approver', () => {
  const out = financeNotifications({ kind: 'budgetLine', record: { ...budget, status: 'submitted', assignedReviewerId: 'approverA' }, actorId: 'officer', actorName: 'The officer', approvers, projectName: 'BCCeC' });
  assert.equal(out.length, 1);
  assert.equal(out[0].recipientId, 'approverA');
  assert.match(out[0].title, /budget is waiting for your approval/);
  assert.match(out[0].body, /The officer sent you a budget for 1\.1\.1\.1 Data tools \(BCCeC\)/);
  assert.equal(out[0].link, '/finance/approvals?open=b1');
});

test('sent to nobody: everyone who may clear that kind hears, never the preparer', () => {
  const budgets = financeNotifications({ kind: 'budgetLine', record: { ...budget, status: 'submitted' }, actorId: 'officer', approvers });
  assert.deepEqual(budgets.map((n) => n.recipientId).sort(), ['approverA', 'approverB']);
  const pay = financeNotifications({ kind: 'expenditure', record: { ...budget, $id: 'e1', status: 'submitted', createdBy: 'approverA' }, actorId: 'approverA', approvers });
  assert.deepEqual(pay.map((n) => n.recipientId).sort(), ['approverB', 'reviewer']);
  assert.equal(pay[0].link, '/finance/review-queue?open=e1');
});

test('a decision goes back to the preparer, with the comment and no amount', () => {
  const out = financeNotifications({ kind: 'expenditure', record: { ...budget, $id: 'e1', amount: 999, status: 'returned', reviewerComment: 'Attach the receipt' }, actorId: 'approverA', actorName: 'Approver A' });
  assert.equal(out.length, 1);
  assert.equal(out[0].recipientId, 'officer');
  assert.equal(out[0].title, 'Your payment was returned for correction');
  assert.match(out[0].body, /Comment: Attach the receipt/);
  assert.doesNotMatch(out[0].body, /999/);
  assert.equal(out[0].link, '/finance/expenses?projectId=p1&open=e1');
});

test('nobody is told about their own action; drafts tell nobody', () => {
  assert.deepEqual(financeNotifications({ kind: 'budgetLine', record: { ...budget, status: 'approved', createdBy: 'approverA' }, actorId: 'approverA' }), []);
  assert.deepEqual(financeNotifications({ kind: 'budgetLine', record: { ...budget, status: 'draft' }, actorId: 'officer', approvers }), []);
  assert.deepEqual(financeNotifications({ kind: 'budgetLine', record: { ...budget, status: 'submitted', assignedReviewerId: 'officer' }, actorId: 'officer', approvers }), []);
});

test('a validated budget with no named approver goes to the Budget Approvers', () => {
  const out = financeNotifications({ kind: 'budgetLine', record: { ...budget, status: 'submitted', validationStatus: 'validated' }, actorId: 'reviewer', actorName: 'Rev', approvers });
  assert.deepEqual(out.map((n) => n.recipientId).sort(), ['approverA', 'approverB']);
  assert.match(out[0].title, /ready for your approval/);
});

test('a batch of budgets is one message to the chosen approver', () => {
  const out = batchBudgetNotification({ count: 12, assignedReviewerId: 'approverB', actorId: 'officer', actorName: 'The officer', projectId: 'p1', projectName: 'BCCeC' });
  assert.equal(out.length, 1);
  assert.equal(out[0].title, '12 budgets are waiting for your approval');
  assert.deepEqual(batchBudgetNotification({ count: 3, assignedReviewerId: null, actorId: 'officer' }), []);
});
