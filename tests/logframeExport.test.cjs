const test = require('node:test');
const assert = require('node:assert/strict');
const { budgetItemKey, summarizeLogframe, withoutBudget } = require('../lib/logframe/logframeDomain');
const { logframeSheets, detailedBudgetSheet } = require('../lib/logframe/exportRows');

const items = [
  { $id: 'o', code: '1', level: 'outcome', title: 'Outcome one' },
  { $id: 'p', code: '1.1', parentCode: '1', level: 'output', title: 'Output one' },
  {
    $id: 'x', code: '1.1.1', parentCode: '1.1', level: 'activity', title: 'Train champions', status: 'postponed',
    budgetAmount: 300, budgetCurrency: 'GBP', resources: 'Venue: 2 × 1 × 1 × 100 = GBP 200 (Hire)\nTransport: GBP 100',
    plannedMonths: ['2025-06', '2025-08'], actualByCurrency: { GBP: 350 }, lineActuals: { [budgetItemKey('Venue')]: { GBP: 250 } },
  },
];

test('the logframe download has no detailed budget; Finance gets it with actual and variance', () => {
  const { tree } = summarizeLogframe(items);
  const sheets = logframeSheets({ tree, canViewBudget: true });
  assert.deepEqual(sheets.map((s) => s.name), ['Logframe', 'Workplan']);
  const sheet = detailedBudgetSheet({ tree });
  assert.equal(sheet.name, 'Detailed budget');
  const budget = sheet.rows;
  assert.equal(budget[0][9], 'Actual (GBP)');
  const total = budget.find((r) => r[0] === '1.1.1');
  assert.deepEqual(total.slice(7), [300, '', 350, -50, 'Postponed']);
  assert.equal(budget.find((r) => r[0] === '1')[10], -50);
  const workplanRow = sheets[1].rows.find((r) => r[0] === '1.1.1');
  assert.equal(workplanRow[10], 'Jun 2025 – Aug 2025');
});

test('the team gets no amounts anywhere', () => {
  const { tree } = summarizeLogframe(items.map(withoutBudget));
  const sheets = logframeSheets({ tree, canViewBudget: false });
  assert.deepEqual(sheets.map((s) => s.name), ['Logframe', 'Workplan']);
  const text = JSON.stringify(sheets);
  assert.doesNotMatch(text, /300|350|GBP|Budget \(/);
  assert.match(text, /Venue\\nTransport/);
});

test('budget lines appear under their activity in the detailed budget', () => {
  const { tree } = summarizeLogframe(items);
  const budget = detailedBudgetSheet({ tree }).rows;
  const at = budget.findIndex((r) => r[0] === '1.1.1');
  assert.equal(budget[at][2], 'Activity total');
  assert.deepEqual(budget[at + 1].slice(2, 11), ['Venue', 2, 1, 1, 100, 200, 'Hire', 250, -50]);
  assert.deepEqual(budget[at + 2].slice(2, 11), ['Transport', '', '', '', '', 100, '', 0, 100]);
  assert.deepEqual(budget[at + 3].slice(2, 11), ['Spent on the activity, not assigned to a budget line', '', '', '', '', '', '', 100, '']);
});

test('the logframe sheet lists the events held under each activity', () => {
  const withEvents = items.map((i) => (i.level === 'activity' ? { ...i, events: [{ $id: 'e', date: '2026-09-19', title: 'Kyabazinga Coronation', district: 'Mayuge', people: 900 }] } : i));
  const { tree } = summarizeLogframe(withEvents);
  const sheet = logframeSheets({ tree })[0].rows;
  assert.equal(sheet[0].at(-1), 'Participant log events');
  assert.equal(sheet.find((r) => r[0] === '1.1.1').at(-1), '2026-09-19 Kyabazinga Coronation, Mayuge (900 people)');
});
