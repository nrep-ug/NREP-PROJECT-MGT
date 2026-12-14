const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseLevelLabel, normalizeLevel, normalizeStatus, parseIndicators, parentCodeOf, compareCodes,
  planImport, summarizeLogframe, parseBudgetLines, plannedSpan,
} = require('../lib/logframe/logframeDomain');

const row = (over) => ({
  Code: '', Level: '', 'Level name': '', Title: '', Description: '', Indicators: '', Deliverable: '', Partners: '',
  Resources: '', 'Means of verification': '', Responsible: '', Status: '', Budget: '', Currency: '', 'Planned months': '', ...over,
});

test('logframe: workplan labels in the shapes the donors use', () => {
  assert.deepEqual(parseLevelLabel('Outcome 1.1 '), { level: 'outcome', code: '1.1', rest: '' });
  assert.deepEqual(parseLevelLabel('2.1 Outcome '), { level: 'outcome', code: '2.1', rest: '' });
  assert.deepEqual(parseLevelLabel('Output 2.1.1'), { level: 'output', code: '2.1.1', rest: '' });
  assert.equal(parseLevelLabel('Activity 1.1.1.1: Facilitate the co-development').rest, 'Facilitate the co-development');
  assert.equal(parseLevelLabel('Activity1.1.2.1 Enhance the EAE').code, '1.1.2.1');
  assert.equal(parseLevelLabel('ACTIVITY 3.2.1: Conducting outreach').level, 'activity');
  assert.equal(parseLevelLabel('Learn'), null);
  assert.equal(normalizeLevel('Outcome Area'), 'pathway');
  assert.equal(normalizeLevel('TASK'), 'pathway');
});

test('logframe: statuses, codes and indicators', () => {
  assert.equal(normalizeStatus('On track'), 'on_track');
  assert.equal(normalizeStatus('4. Not started'), 'not_started');
  assert.equal(normalizeStatus('5. In preparation'), 'in_preparation');
  assert.equal(normalizeStatus('Maybe'), null);
  assert.equal(parentCodeOf('1.1.1.1'), '1.1.1');
  assert.equal(parentCodeOf('3'), null);
  assert.ok(compareCodes('1.10', '1.9') > 0);
  assert.deepEqual(parseIndicators('1.1.2.a Number of mechanisms\n1.1.2.b Number of actors\nreached through them'), [
    { code: '1.1.2.a', statement: 'Number of mechanisms' },
    { code: '1.1.2.b', statement: 'Number of actors reached through them' },
  ]);
  assert.deepEqual(parseIndicators('3.3.1 b Number of districts'), [{ code: '3.3.1.b', statement: 'Number of districts' }]);
  assert.equal(parseIndicators('1.1 Number of things')[0].code, null);
});

const sample = () => [
  row({ Code: '1', Level: 'Pathway', 'Level name': 'Pathway', Title: 'Learn' }),
  row({ Code: '1.1', Level: 'Outcome', Title: 'A culture of learning', Indicators: '1.1.a Level of collaboration' }),
  row({ Code: '1.1.1', Level: 'Output', Title: 'Learning products', Indicators: '1.1.1.a Number of learning products' }),
  row({ Code: '1.1.1.1', Level: 'Activity', Title: 'Co-develop tools', Indicators: '1.1.1.a Number of learning products', Status: 'On track', Budget: '16805', Currency: 'EUR', 'Planned months': '2026-06; 2026-07' }),
  row({ Code: '1.1.1.2', Level: 'Activity', Title: 'Rapid assessment', Status: 'Delayed', Budget: '3,537.50', Currency: 'EUR' }),
];

test('logframe: a valid file plans cleanly', () => {
  const plan = planImport(sample(), [{ code: '1' }, { code: '9' }]);
  assert.deepEqual(plan.errors, []);
  assert.deepEqual(plan.counts.byLevel, { goal: 0, pathway: 1, outcome: 1, output: 1, activity: 2 });
  assert.deepEqual([plan.counts.create, plan.counts.update, plan.counts.remove, plan.counts.indicators], [4, 1, 1, 2]);
  const act = plan.items.find((i) => i.code === '1.1.1.1');
  assert.deepEqual(act.indicatorRefs, ['1.1.1.a']); // activities reference, they don't copy
  assert.deepEqual(act.plannedMonths, ['2026-06', '2026-07']);
  assert.equal(plan.items.find((i) => i.code === '1.1.1.2').budgetAmount, 3537.5);
});

test('logframe: duplicate codes, missing parents and bad values are errors', () => {
  const rows = [...sample(),
    row({ Code: '1.1.1.1', Level: 'Activity', Title: 'Again' }),
    row({ Code: '2.1.1', Level: 'Output', Title: 'Orphan' }),
    row({ Code: '1.1.1.3', Level: 'Activity', Title: 'Odd', Status: 'Maybe', Budget: 'lots', Currency: 'EUR' }),
    row({ Code: '1.1.2', Level: 'Outcome', Title: 'Wrong level' }),
  ];
  const { errors } = planImport(rows);
  assert.ok(errors.some((e) => /already used on row 5/.test(e)));
  assert.ok(errors.some((e) => /parent 2.1 is not in the file/.test(e)));
  assert.ok(errors.some((e) => /Status "Maybe"/.test(e)));
  assert.ok(errors.some((e) => /Budget "lots"/.test(e)));
  assert.ok(errors.some((e) => /not a higher level/.test(e)));
});

test('logframe: an activity pointing at another output\'s indicator is a warning', () => {
  const rows = [...sample(), row({ Code: '1.1.1.3', Level: 'Activity', Title: 'Mismatch', Indicators: '3.1.1.a Number of policies' })];
  const { errors, warnings } = planImport(rows);
  assert.deepEqual(errors, []);
  assert.ok(warnings.some((w) => /indicator 3.1.1.a is not defined/.test(w)));
});

test('logframe: activity budgets and statuses roll up; currencies stay apart', () => {
  const plan = planImport([...sample(),
    row({ Code: '1.1.2', Level: 'Output', Title: 'Platform' }),
    row({ Code: '1.1.2.1', Level: 'Activity', Title: 'Desk', Budget: '100', Currency: 'USD', Status: 'Completed' }),
  ]);
  const items = plan.items.map((it, i) => ({ ...it, $id: String(i) }));
  const { tree, totals } = summarizeLogframe(items, plan.indicators);
  assert.equal(tree.length, 1);
  assert.deepEqual(tree[0].budgetByCurrency, { EUR: 20342.5, USD: 100 });
  assert.equal(tree[0].activityCount, 3);
  assert.deepEqual(totals.statusCounts, { on_track: 1, delayed: 1, completed: 1 });
  const outcome = tree[0].children[0];
  assert.equal(outcome.indicators[0].code, '1.1.a');
  assert.deepEqual(outcome.children.map((c) => c.code), ['1.1.1', '1.1.2']);
});

test('logframe: two donor phases in one project (BCCeC layout) keep their budgets apart', () => {
  const rows = [
    row({ Code: '1', Level: 'goal', 'Level name': 'Phase', Title: 'Phase I' }),
    row({ Code: '1.1', Level: 'outcome', 'Level name': 'Outcome Area', Title: 'Identification of key groups' }),
    row({ Code: '1.1.1', Level: 'output', Title: 'Market need conducted' }),
    row({ Code: '1.1.1.1', Level: 'activity', Title: 'Develop tools', Budget: '39516', Currency: 'GBP' }),
    row({ Code: '1.1.1.2', Level: 'activity', Title: 'Analyse data', Description: 'Budget is held on Activity 1.1.1.1.' }),
    row({ Code: '2', Level: 'goal', 'Level name': 'Phase', Title: 'Phase II' }),
    row({ Code: '2.1', Level: 'outcome', 'Level name': 'Task', Title: 'Publicise KM systems' }),
    row({ Code: '2.1.1', Level: 'output', Title: 'KM systems upgraded' }),
    row({ Code: '2.1.1.1', Level: 'activity', Title: 'Upload documents', Budget: '14,790', Currency: 'GBP' }),
  ];
  const plan = planImport(rows);
  assert.deepEqual(plan.errors, []);
  assert.deepEqual(plan.counts.byLevel, { goal: 2, pathway: 0, outcome: 2, output: 2, activity: 3 });
  const { tree, totals } = summarizeLogframe(plan.items, plan.indicators);
  assert.deepEqual(tree.map((n) => [n.code, n.levelLabel, n.budgetByCurrency]), [
    ['1', 'Phase', { GBP: 39516 }],
    ['2', 'Phase', { GBP: 14790 }],
  ]);
  assert.equal(tree[1].children[0].levelLabel, 'Task');
  assert.deepEqual(totals.budgetByCurrency, { GBP: 54306 });
  assert.equal(totals.activityCount, 3);
});

test('logframe: a phase cannot sit under an activity, and a repeated code is refused', () => {
  const plan = planImport([
    row({ Code: '1', Level: 'goal', Title: 'Phase I' }),
    row({ Code: '1.1', Level: 'activity', Title: 'A' }),
    row({ Code: '1.1.1', Level: 'output', Title: 'B' }),
    row({ Code: '1.1', Level: 'activity', Title: 'Again' }),
  ]);
  assert.ok(plan.errors.some((e) => /1\.1\.1 sits under Activity 1\.1/.test(e)));
  assert.ok(plan.errors.some((e) => /code 1\.1 is already used/.test(e)));
});

test('logframe: budget lines are read from Resources only when they add up', () => {
  const item = { budgetAmount: 8300, budgetCurrency: 'GBP', resources: 'Laptops: 8 × 1 × 1 × 850 = GBP 6,800 (COA 12406)\nVenue (hire): GBP 1,500' };
  assert.deepEqual(parseBudgetLines(item), [
    { detail: 'Laptops', quantity: 8, frequency: 1, people: 1, unitCost: 850, total: 6800, heading: 'COA 12406' },
    { detail: 'Venue (hire)', quantity: null, frequency: null, people: null, unitCost: null, total: 1500, heading: '' },
  ]);
  assert.deepEqual(parseBudgetLines({ ...item, budgetAmount: 9000 }), []);
  assert.deepEqual(parseBudgetLines({ budgetAmount: 10, budgetCurrency: 'EUR', resources: 'Facilitators, venue' }), []);
});

test('logframe: an empty Status cell keeps the status set in the app', () => {
  const file = [row({ Code: '1', Level: 'activity', Title: 'A' }), row({ Code: '2', Level: 'activity', Title: 'B', Status: 'Delayed' })];
  const plan = planImport(file, [{ code: '1', status: 'completed' }, { code: '2', status: 'completed' }]);
  assert.deepEqual(plan.items.map((i) => i.status), ['completed', 'delayed']);
});

test('logframe: the dates of a result cover all the activities under it', () => {
  const node = { plannedMonths: [], children: [{ plannedMonths: ['2026-09', '2026-07'] }, { children: [{ plannedMonths: ['2027-01'] }] }] };
  assert.deepEqual(plannedSpan(node), { start: '2026-07', end: '2027-01' });
  assert.equal(plannedSpan({ children: [] }), null);
});

test('budgets: finance, admins, project heads and Team Leads see them, the rest of the team does not', () => {
  const { canSeeBudget, canOpenFinance } = require('../lib/budgetAccess');
  assert.equal(canSeeBudget({ labels: ['staff'], financeRoles: ['finance_reviewer'] }, ['member']), true);
  assert.equal(canSeeBudget({ labels: ['staff', 'admin'], financeRoles: [] }), true);
  assert.equal(canSeeBudget({ labels: ['staff'], financeRoles: [] }, ['manager']), true);
  assert.equal(canSeeBudget({ labels: ['staff'], financeRoles: [] }, ['member']), false);
  // Team Leads see their project's figures, but not the Finance tab.
  assert.equal(canSeeBudget({ labels: ['staff'], financeRoles: [] }, ['member', 'lead']), true);
  assert.equal(canOpenFinance({ labels: ['staff'], financeRoles: [] }, ['member', 'lead']), false);
  assert.equal(canOpenFinance({ labels: ['staff'], financeRoles: [] }, ['owner']), true);
  assert.equal(canSeeBudget(null, ['owner']), false);
});

test('logframe without budget: no amounts are left in the figures or the text', () => {
  const { withoutBudget } = require('../lib/logframe/logframeDomain');
  const item = {
    code: '1.1.1.1', level: 'activity', title: 'Buy laptops', budgetAmount: 7000, budgetCurrency: 'GBP',
    description: 'For the field team\nIt costs about £7000 in all',
    resources: 'Laptops: 8 × 1 × 1 × 850 = GBP 6,800 (COA 12406)\nBags: GBP 200',
  };
  const out = withoutBudget(item);
  assert.equal(out.budgetAmount, null);
  assert.equal(out.resources, 'Laptops\nBags');
  assert.equal(out.description, 'For the field team');
  assert.deepEqual(summarizeLogframe([out]).totals.budgetByCurrency, {});
  assert.equal(item.budgetAmount, 7000);
});

test('a logframe activity becomes a project activity: dates, short name, no amounts', () => {
  const { activityFromItem } = require('../lib/logframe/logframeDomain');
  const title = `Train ${'field officers and partners '.repeat(10)}`.trim();
  const a = activityFromItem({
    code: '1.2.3', level: 'activity', title, status: 'completed', sortOrder: 7, budgetAmount: 900, budgetCurrency: 'GBP',
    description: 'In two regions\nIt costs GBP 900', plannedMonths: ['2028-02', '2027-12'],
  });
  assert.equal(a.activityCode, '1.2.3');
  assert.ok(a.name.length <= 190 && a.name.endsWith('…'));
  assert.equal(a.description, `${title}\n\nIn two regions`);
  assert.equal(a.startDate, '2027-12-01');
  assert.equal(a.dueDate, '2028-02-29');
  assert.equal(a.status, 'reached');
  assert.equal(activityFromItem({ code: '1', title: 'Short', status: 'not_started' }).dueDate, null);
});

test('activity and logframe statuses stay in step without losing detail', () => {
  const { activityStatusFor, itemStatusFor, STATUSES } = require('../lib/logframe/logframeDomain');
  assert.equal(itemStatusFor('reached', 'delayed'), 'completed');
  assert.equal(itemStatusFor('open', 'delayed'), 'delayed');
  assert.equal(itemStatusFor('open', 'completed'), 'on_track');
  // Going there and back gives the same logframe status.
  for (const s of STATUSES) assert.equal(itemStatusFor(activityStatusFor(s), s), s);
});
