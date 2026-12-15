/**
 * The logframe as spreadsheet sheets (lib/xlsx): Logframe, Workplan and,
 * for people who may see amounts, Detailed budget. Built from the summary
 * tree, so totals and actuals match the screen. Pure; tested in
 * tests/logframeExport.test.cjs.
 */

const { LEVEL_LABELS, STATUS_LABELS, budgetLinesWithActuals, parseBudgetLines, plannedSpan } = require('./logframeDomain');

const flatten = (nodes) => nodes.flatMap((n) => [n, ...flatten(n.children || [])]);
const labelOf = (n) => n.levelLabel || LEVEL_LABELS[n.level] || n.level;
const statusOf = (n) => (n.level === 'activity' ? STATUS_LABELS[n.status] || n.status || '' : '');
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthText = (ym) => `${MONTH[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;

/** "Jun 2025 – Aug 2025", or '' when no months are planned. */
function timelineText(node) {
  const span = plannedSpan(node);
  if (!span) return '';
  return span.start === span.end ? monthText(span.start) : `${monthText(span.start)} – ${monthText(span.end)}`;
}

/** "GBP 1,000.00 + EUR 20.00" for cells that mix currencies. */
const mixed = (byCurrency) => Object.entries(byCurrency || {})
  .map(([c, n]) => `${c} ${Number(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`).join(' + ');

function currenciesOf(rows) {
  return [...new Set(rows.flatMap((n) => [...Object.keys(n.budgetByCurrency || {}), ...Object.keys(n.actualByCurrency || {})]))];
}

/** A number when the sheet has one currency (so Excel can add it up), text otherwise. */
const moneyCell = (byCurrency, single) => {
  if (!byCurrency || !Object.keys(byCurrency).length) return '';
  return single ? Object.values(byCurrency)[0] : mixed(byCurrency);
};

function indicatorText(node, statements) {
  if (node.indicators?.length) return node.indicators.map((i) => `${i.code} ${i.statement}`).join('\n');
  return (node.indicatorRefs || []).map((c) => `${c} ${statements.get(c) || ''}`.trim()).join('\n');
}

function logframeSheets({ tree, indicators = [], canViewBudget = false }) {
  const rows = flatten(tree);
  const statements = new Map(indicators.map((i) => [i.code, i.statement]));
  const currencies = currenciesOf(rows);
  const single = currencies.length === 1;
  const unit = single ? ` (${currencies[0]})` : '';
  const who = (n) => [(n.people || []).join(', '), n.responsible].filter(Boolean).join('\n');

  const matrix = [
    ['Code', 'Level', 'Result or activity', 'Indicators', 'Means of verification', 'Responsible', 'Timeline', ...(canViewBudget ? [`Budget${unit}`] : []), 'Status', 'Activities done', 'Participant log events'],
    ...rows.map((n) => [
      n.code, labelOf(n), n.title, indicatorText(n, statements), n.meansOfVerification || '', who(n), timelineText(n),
      ...(canViewBudget ? [moneyCell(n.budgetByCurrency, single)] : []),
      statusOf(n),
      n.level === 'activity' ? '' : `${n.statusCounts?.completed || 0} of ${n.activityCount || 0}`,
      (n.events || []).map((e) => `${e.date} ${e.title}${e.district && !e.title.includes(e.district) ? `, ${e.district}` : ''} (${e.people} people)`).join('\n'),
    ]),
  ];

  // The workplan is for the whole team: no amounts, and budget lines keep only what they are for.
  const workplan = [
    ['No.', 'Level', 'Pathways / Activities', 'Description', 'Indicator', 'Deliverable / Milestone', 'Partner', 'Resources', 'Means of Verification (MOV)', 'Responsible', 'Timeline', 'Planned months', 'Status'],
    ...rows.map((n) => [
      n.code, labelOf(n), n.title, n.description || '', indicatorText(n, statements), n.deliverable || '', n.partners || '',
      parseBudgetLines(n).length ? parseBudgetLines(n).map((l) => l.detail).join('\n') : (n.resources || ''),
      n.meansOfVerification || '', who(n), timelineText(n), (n.plannedMonths || []).map(monthText).join(', '), statusOf(n),
    ]),
  ];

  const sheets = [
    { name: 'Logframe', rows: matrix, widths: [10, 12, 50, 45, 30, 22, 20, ...(canViewBudget ? [16] : []), 14, 12, 50] },
    { name: 'Workplan', rows: workplan, widths: [10, 12, 45, 50, 40, 30, 22, 30, 30, 22, 20, 30, 14] },
  ];
  return sheets;
}

/**
 * The detailed budget (Finance only): activities with their budget lines,
 * actual and variance; outputs and outcomes add up what is under them.
 */
function detailedBudgetSheet({ tree }) {
  const rows = flatten(tree);
  const currencies = currenciesOf(rows);
  const single = currencies.length === 1;
  const unit = single ? ` (${currencies[0]})` : '';
  const budget = [['Code', 'Activity', 'Details', 'Quantity', 'Frequency', 'No. of Personnel', `Unit Cost${unit}`, `Total${unit}`, 'Budget heading', `Actual${unit}`, `Variance${unit}`, 'Status']];
  const num = (v) => (v || v === 0 ? v : '');
  for (const n of rows) {
    if (n.level !== 'activity') {
      budget.push([n.code, `${labelOf(n)} ${n.code}: ${n.title}`, '', '', '', '', '', moneyCell(n.budgetByCurrency, single), '', moneyCell(n.actualByCurrency, single), moneyCell(n.varianceByCurrency, single), '']);
      continue;
    }
    const { lines, unassigned } = budgetLinesWithActuals(n);
    const activity = [n.code, n.title];
    const lineMoney = (v) => (single ? v : `${n.budgetCurrency} ${v}`);
    const tail = [moneyCell(n.actualByCurrency, single), moneyCell(n.varianceByCurrency, single), statusOf(n)];
    if (!lines.length) {
      budget.push([...activity, n.resources || '', '', '', '', '', moneyCell(n.budgetByCurrency, single), '', ...tail]);
      continue;
    }
    // Activity total first, then each line with its own actual and variance.
    budget.push([...activity, 'Activity total', '', '', '', '', moneyCell(n.budgetByCurrency, single), '', ...tail]);
    for (const l of lines) {
      budget.push(['', '', l.detail, num(l.quantity), num(l.frequency), num(l.people), num(l.unitCost), lineMoney(l.total), l.heading, lineMoney(l.actual), lineMoney(l.variance), '']);
    }
    if (unassigned) budget.push(['', '', 'Spent on the activity, not assigned to a budget line', '', '', '', '', '', '', lineMoney(unassigned), '', '']);
  }
  return { name: 'Detailed budget', rows: budget, widths: [10, 45, 40, 10, 10, 12, 14, 16, 18, 16, 16, 14] };
}

module.exports = { logframeSheets, detailedBudgetSheet, timelineText };
