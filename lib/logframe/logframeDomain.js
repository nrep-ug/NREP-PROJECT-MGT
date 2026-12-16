/**
 * Project logframe: the results chain (pathway → outcome → output →
 * activity) with indicators, read from a donor workplan.
 *
 * The CODE carries the structure: "1.1.1.1" sits under "1.1.1", which sits
 * under "1.1", under "1". The same codes are used for the project's
 * activities (pms_milestones.activityCode) and budget lines, so budget and
 * spend roll up from activities to outputs, outcomes and pathways.
 *
 * Donors name the levels differently (Power for Food: Pathway / Outcome /
 * Output / Activity; BCCeC: Outcome Area or Task / Output / Activity), so
 * each item keeps the donor's own label as well as a standard level.
 *
 * Pure functions only — unit tested in tests/logframeDomain.test.cjs.
 */

const LEVELS = ['goal', 'pathway', 'outcome', 'output', 'activity'];
const LEVEL_LABELS = { goal: 'Goal', pathway: 'Pathway', outcome: 'Outcome', output: 'Output', activity: 'Activity' };
// Order is how they are listed. New values are only ever appended in the
// database (npm run schema:logframe adds them), never renamed.
const STATUSES = ['not_started', 'in_preparation', 'on_track', 'delayed', 'postponed', 'completed', 'cancelled'];
const STATUS_LABELS = {
  not_started: 'Not started',
  in_preparation: 'In preparation',
  on_track: 'On track',
  delayed: 'Delayed',
  postponed: 'Postponed',
  completed: 'Completed',
  cancelled: 'Cancelled',
};
const CURRENCIES = ['USD', 'EUR', 'GBP', 'KES', 'UGX', 'TZS'];

/** Columns of the standard import template, in order. */
const TEMPLATE_COLUMNS = [
  'Code', 'Level', 'Level name', 'Title', 'Description', 'Indicators', 'Deliverable', 'Partners',
  'Resources', 'Means of verification', 'Responsible', 'Status', 'Budget', 'Currency', 'Planned months',
];

const LIMITS = {
  code: 32, levelLabel: 40, title: 1000, description: 20000, deliverable: 1500, partners: 500,
  resources: 1000, meansOfVerification: 1500, responsible: 300, indicatorStatement: 1000, lineComment: 1000,
};

const CODE_RE = /^\d+(?:\.\d+)*$/;
// "1.1.1.a Number of …"; also accepts "3.3.1 b Number of …" (space for the dot).
const INDICATOR_CODE_RE = /^(\d+(?:\.\d+)*)[.\s]([a-z])(?![a-z])[\s.:)-]*/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

const clean = (value) => String(value ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').trim();

/** "1.1.1" → "1.1"; top-level → null. */
function parentCodeOf(code) {
  const parts = String(code).split('.');
  return parts.length > 1 ? parts.slice(0, -1).join('.') : null;
}

/** Sort "1.10" after "1.9". */
function compareCodes(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const d = (pa[i] ?? -1) - (pb[i] ?? -1);
    if (d) return d;
  }
  return 0;
}

/** Free text such as "Outcome", "Outcome Area", "TASK", "Pathway" → standard level. */
function normalizeLevel(value) {
  const v = clean(value).toLowerCase();
  if (!v) return null;
  if (LEVELS.includes(v)) return v;
  if (/^(goal|impact|objective)/.test(v)) return 'goal';
  if (/^(pathway|task|component|result area|outcome area)/.test(v)) return 'pathway';
  if (/^outcome/.test(v)) return 'outcome';
  if (/^output|^milestone/.test(v)) return 'output';
  if (/^activit/.test(v)) return 'activity';
  return null;
}

/**
 * Read a workplan cell such as "Outcome 1.1", "2.1 Outcome",
 * "Output 2.1.1", "Activity 1.1.1.1: Facilitate …" or "Activity1.1.2.1 …".
 * Returns { level, code, rest } or null.
 */
function parseLevelLabel(text) {
  const t = clean(text).replace(/\n+/g, ' ');
  const word = '(goal|impact|pathway|task|outcome area|outcome|output|activity)';
  let m = t.match(new RegExp(`^${word}\\s*(\\d+(?:\\.\\d+)*)\\.?\\s*[:.\\-–]?\\s*(.*)$`, 'i'));
  if (m) return { level: normalizeLevel(m[1]), code: m[2], rest: clean(m[3]) };
  m = t.match(new RegExp(`^(\\d+(?:\\.\\d+)*)\\.?\\s+${word}\\b\\s*[:.\\-–]?\\s*(.*)$`, 'i'));
  if (m) return { level: normalizeLevel(m[2]), code: m[1], rest: clean(m[3]) };
  return null;
}

/** "On track", "4. Not started", "in-preparation" → standard status; unknown → null. */
function normalizeStatus(value) {
  const v = clean(value).toLowerCase().replace(/^\d+\.\s*/, '').replace(/[\s-]+/g, '_');
  if (!v) return null;
  if (STATUSES.includes(v)) return v;
  if (v === 'ongoing' || v === 'in_progress') return 'on_track';
  if (v === 'done' || v === 'complete') return 'completed';
  if (v === 'deferred' || v === 'rescheduled') return 'postponed';
  if (v === 'canceled') return 'cancelled';
  if (v === 'not_yet_started' || v === 'pending') return 'not_started';
  return null;
}

/**
 * Split an indicators cell into coded indicators:
 * "1.1.1.a Number of … \n 1.1.1.b Number of …" → [{ code, statement }].
 * Lines without a code continue the previous indicator.
 */
function parseIndicators(text) {
  const out = [];
  for (const raw of clean(text).split('\n')) {
    const line = clean(raw);
    if (!line) continue;
    const m = line.match(INDICATOR_CODE_RE);
    if (m) out.push({ code: `${m[1]}.${m[2]}`, statement: clean(line.slice(m[0].length)) });
    else if (out.length) out[out.length - 1].statement = clean(`${out[out.length - 1].statement} ${line}`);
    else out.push({ code: null, statement: line });
  }
  return out.filter((i) => i.statement);
}

function parseAmount(value) {
  const v = clean(value).replace(/,/g, '');
  if (!v || /^n\.?a\.?$/i.test(v) || v === '-') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

/** "2026-03; 2026-04" or "2026-03, 2026-04" → ['2026-03', '2026-04']. */
function parseMonths(value) {
  return [...new Set(clean(value).split(/[;,\s]+/).filter(Boolean))].sort();
}

const BUDGET_LINE_RE = /^(.+): (?:([\d.,]+) × ([\d.,]+) × ([\d.,]+) × ([\d.,]+) = )?([A-Z]{3}) ([\d.,]+)(?: \((.+)\))?$/;

/**
 * Read the budget lines kept in an activity's Resources cell, one per line:
 *   "Laptops: 8 × 1 × 1 × 850 = GBP 6,800 (COA 12406)"
 *   (quantity × frequency × people × unit cost = total), or just
 *   "Laptops: GBP 6,800 (COA 12406)".
 * Returns [] for ordinary text, or when the lines do not add up to the budget.
 */
function parseBudgetLines(item) {
  const text = clean(item?.resources);
  if (!text || !item.budgetAmount) return [];
  const num = (v) => (v === undefined ? null : Number(v.replace(/,/g, '')));
  const lines = [];
  for (const raw of text.split('\n')) {
    const m = clean(raw).match(BUDGET_LINE_RE);
    if (!m || m[6] !== item.budgetCurrency) return [];
    lines.push({ detail: m[1], quantity: num(m[2]), frequency: num(m[3]), people: num(m[4]), unitCost: num(m[5]), total: num(m[7]), heading: m[8] || '' });
  }
  const sum = lines.reduce((s, l) => s + l.total, 0);
  return Math.abs(sum - item.budgetAmount) < 0.01 ? lines : [];
}

/**
 * A short, stable tag for a budget line, made from its wording (case and
 * spacing ignored): "bi" + 8 hex characters. Payments store this instead of
 * the wording because the payments table is near the database's row-size
 * limit and line names run to 150 characters. Rewording a line in the
 * logframe gives it a new tag.
 */
function budgetItemKey(detail) {
  let hash = 0x811c9dc5;
  for (const ch of String(detail || '').replace(/\s+/g, ' ').trim().toLowerCase()) {
    hash ^= ch.codePointAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `bi${hash.toString(16).padStart(8, '0')}`;
}

/**
 * An activity's budget lines with what was spent on each: payments that named
 * the line (item.lineActuals, keyed by budgetItemKey, from Finance), line variance = line total −
 * actual. unassigned = the rest of the activity's actual (payments that named
 * no line, adjustments). A detail named twice gets its actual on the first line.
 */
function budgetLinesWithActuals(item) {
  const lines = parseBudgetLines(item);
  const currency = item.budgetCurrency;
  const spent = item.lineActuals || {};
  const used = new Set();
  let assigned = 0;
  const rows = lines.map((l) => {
    const key = budgetItemKey(l.detail);
    const actual = used.has(key) ? 0 : Math.round((spent[key]?.[currency] || 0) * 100) / 100;
    used.add(key);
    assigned += actual;
    return { ...l, key, actual, variance: Math.round((l.total - actual) * 100) / 100 };
  });
  const activityActual = item.actualByCurrency?.[currency] || 0;
  const unassigned = lines.length ? Math.round((activityActual - assigned) * 100) / 100 : 0;
  return { lines: rows, unassigned };
}

/**
 * Validate one template row (an object keyed by TEMPLATE_COLUMNS).
 * Returns { item, indicators, errors, warnings }.
 */
function validateTemplateRow(row, rowNumber) {
  const errors = [];
  const warnings = [];
  const where = `Row ${rowNumber}`;
  const code = clean(row.Code).replace(/\.$/, '');
  const level = normalizeLevel(row.Level);
  const title = clean(row.Title);
  if (!code) errors.push(`${where}: Code is missing.`);
  else if (!CODE_RE.test(code)) errors.push(`${where}: Code "${code}" must be numbers separated by dots, like 1.2.3.`);
  if (!level) errors.push(`${where}: Level "${clean(row.Level)}" must be one of ${LEVELS.join(', ')} (or Task / Outcome Area).`);
  if (!title) errors.push(`${where}: Title is missing.`);

  const statusText = clean(row.Status);
  const status = statusText ? normalizeStatus(statusText) : 'not_started';
  if (statusText && !status) errors.push(`${where}: Status "${statusText}" must be one of: ${Object.values(STATUS_LABELS).join(', ')}.`);

  const budget = parseAmount(row.Budget);
  if (Number.isNaN(budget)) errors.push(`${where}: Budget "${clean(row.Budget)}" is not a number.`);
  if (budget !== null && budget < 0) errors.push(`${where}: Budget cannot be negative.`);
  const currency = clean(row.Currency).toUpperCase() || null;
  if (currency && !CURRENCIES.includes(currency)) errors.push(`${where}: Currency "${currency}" must be one of ${CURRENCIES.join(', ')}.`);
  if (budget !== null && !Number.isNaN(budget) && !currency) errors.push(`${where}: Give the currency for the budget.`);

  const months = parseMonths(row['Planned months']);
  const badMonth = months.find((m) => !MONTH_RE.test(m));
  if (badMonth) errors.push(`${where}: Planned month "${badMonth}" must look like 2026-03.`);

  const fields = {
    title, description: clean(row.Description), deliverable: clean(row.Deliverable), partners: clean(row.Partners),
    resources: clean(row.Resources), meansOfVerification: clean(row['Means of verification']), responsible: clean(row.Responsible),
    levelLabel: clean(row['Level name']),
  };
  for (const [key, value] of Object.entries(fields)) {
    if (value.length > LIMITS[key]) errors.push(`${where}: ${key} is longer than ${LIMITS[key]} characters.`);
  }

  const parsed = parseIndicators(row.Indicators);
  const indicators = [];
  const indicatorRefs = [];
  for (const ind of parsed) {
    if (ind.statement.length > LIMITS.indicatorStatement) errors.push(`${where}: an indicator is longer than ${LIMITS.indicatorStatement} characters.`);
    // An activity row usually repeats its output's indicator: keep a reference, not a copy.
    if (level === 'activity') { if (ind.code) indicatorRefs.push(ind.code); continue; }
    if (!ind.code) { warnings.push(`${where}: an indicator has no code (like ${code || '1.1'}.a) and was given one.`); }
    indicators.push(ind);
  }
  indicators.forEach((ind, i) => { if (!ind.code) ind.code = `${code}.${String.fromCharCode(97 + i)}`; });

  const item = {
    code,
    level,
    parentCode: code ? parentCodeOf(code) : null,
    levelLabel: fields.levelLabel || (level ? LEVEL_LABELS[level] : ''),
    title: fields.title,
    description: fields.description || null,
    deliverable: fields.deliverable || null,
    partners: fields.partners || null,
    resources: fields.resources || null,
    meansOfVerification: fields.meansOfVerification || null,
    responsible: fields.responsible || null,
    status: status || 'not_started',
    budgetAmount: Number.isNaN(budget) ? null : budget,
    budgetCurrency: currency,
    plannedMonths: badMonth ? [] : months,
    indicatorRefs: [...new Set(indicatorRefs)],
  };
  return { item, indicators: indicators.map((ind, i) => ({ itemCode: code, code: ind.code, statement: ind.statement, sortOrder: i })), errors, warnings };
}

/**
 * Check a whole template file before anything is saved.
 * existing: items already stored for the project (to report create/update).
 * Returns { items, indicators, errors, warnings, counts }.
 */
function planImport(rows, existing = []) {
  const errors = [];
  const warnings = [];
  const items = [];
  const indicators = [];
  const seen = new Map();
  const statusByCode = new Map(existing.map((e) => [e.code, e.status]));
  rows.forEach((row, i) => {
    const rowNumber = i + 2; // row 1 is the header
    const blank = TEMPLATE_COLUMNS.every((c) => !clean(row[c]));
    if (blank) return;
    const r = validateTemplateRow(row, rowNumber);
    errors.push(...r.errors);
    warnings.push(...r.warnings);
    if (r.errors.length) return;
    if (seen.has(r.item.code)) {
      errors.push(`Row ${rowNumber}: code ${r.item.code} is already used on row ${seen.get(r.item.code)}. Give each item its own code.`);
      return;
    }
    seen.set(r.item.code, rowNumber);
    // An empty Status cell keeps the status already set in the app.
    if (!clean(row.Status) && statusByCode.get(r.item.code)) r.item.status = statusByCode.get(r.item.code);
    items.push({ ...r.item, sortOrder: 0 });
    indicators.push(...r.indicators);
  });

  const byCode = new Map(items.map((it) => [it.code, it]));
  const rank = (level) => LEVELS.indexOf(level);
  for (const it of items) {
    if (!it.parentCode) continue;
    const parent = byCode.get(it.parentCode);
    if (!parent) errors.push(`${LEVEL_LABELS[it.level]} ${it.code}: its parent ${it.parentCode} is not in the file.`);
    else if (rank(parent.level) >= rank(it.level)) errors.push(`${LEVEL_LABELS[it.level]} ${it.code} sits under ${LEVEL_LABELS[parent.level]} ${parent.code}, which is not a higher level.`);
  }
  // Activities should point at indicators of their own output (or outcome).
  const indicatorCodes = new Set(indicators.map((ind) => ind.code));
  for (const it of items) {
    for (const ref of it.indicatorRefs) {
      if (!indicatorCodes.has(ref)) warnings.push(`Activity ${it.code}: indicator ${ref} is not defined on any outcome or output.`);
      else if (!ref.startsWith(`${it.parentCode}.`) && !ref.startsWith(`${parentCodeOf(it.parentCode || '') || '#'}.`)) {
        warnings.push(`Activity ${it.code}: indicator ${ref} belongs to a different output.`);
      }
    }
  }

  items.sort((a, b) => compareCodes(a.code, b.code));
  items.forEach((it, i) => { it.sortOrder = i; });
  const existingCodes = new Set(existing.map((e) => e.code));
  const counts = {
    rows: items.length,
    create: items.filter((it) => !existingCodes.has(it.code)).length,
    update: items.filter((it) => existingCodes.has(it.code)).length,
    remove: existing.filter((e) => !byCode.has(e.code)).length,
    indicators: indicators.length,
    byLevel: Object.fromEntries(LEVELS.map((l) => [l, items.filter((it) => it.level === l).length])),
  };
  return { items, indicators, errors, warnings, counts };
}

/**
 * Nest stored items into a tree and roll activity budgets up the chain.
 * Budgets in different currencies are kept apart, never added together.
 */
/** Budget minus actual, per currency (positive = still to spend, negative = overspent). */
function varianceOf(budget = {}, actual = {}) {
  const out = {};
  for (const c of new Set([...Object.keys(budget), ...Object.keys(actual)])) {
    out[c] = Math.round(((budget[c] || 0) - (actual[c] || 0)) * 100) / 100;
  }
  return out;
}

function buildTree(items, indicators = []) {
  const indicatorsByItem = new Map();
  for (const ind of indicators) {
    if (!indicatorsByItem.has(ind.itemCode)) indicatorsByItem.set(ind.itemCode, []);
    indicatorsByItem.get(ind.itemCode).push(ind);
  }
  const nodes = new Map(items.map((it) => [it.code, {
    ...it,
    indicators: (indicatorsByItem.get(it.code) || []).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    children: [],
    budgetByCurrency: {},
    // Approved spending from Finance is only ever recorded against activities.
    actualByCurrency: it.level === 'activity' ? { ...(it.actualByCurrency || {}) } : {},
    activityCount: 0,
    statusCounts: {},
  }]));
  const roots = [];
  for (const node of [...nodes.values()].sort((a, b) => compareCodes(a.code, b.code))) {
    const parent = node.parentCode ? nodes.get(node.parentCode) : null;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  const roll = (node) => {
    if (node.level === 'activity') {
      node.activityCount = 1;
      node.statusCounts = { [node.status]: 1 };
      if (node.budgetAmount && node.budgetCurrency) node.budgetByCurrency = { [node.budgetCurrency]: node.budgetAmount };
    }
    for (const child of node.children) {
      roll(child);
      node.activityCount += child.activityCount;
      for (const [s, n] of Object.entries(child.statusCounts)) node.statusCounts[s] = (node.statusCounts[s] || 0) + n;
      for (const [c, n] of Object.entries(child.budgetByCurrency)) node.budgetByCurrency[c] = Math.round(((node.budgetByCurrency[c] || 0) + n) * 100) / 100;
      for (const [c, n] of Object.entries(child.actualByCurrency)) node.actualByCurrency[c] = Math.round(((node.actualByCurrency[c] || 0) + n) * 100) / 100;
    }
    // A level above activity with its own budget and no costed activities keeps its own figure.
    if (node.level !== 'activity' && !Object.keys(node.budgetByCurrency).length && node.budgetAmount && node.budgetCurrency) {
      node.budgetByCurrency = { [node.budgetCurrency]: node.budgetAmount };
    }
    node.varianceByCurrency = varianceOf(node.budgetByCurrency, node.actualByCurrency);
  };
  roots.forEach(roll);
  return roots;
}

function summarizeLogframe(items, indicators = []) {
  const tree = buildTree(items, indicators);
  const total = { activityCount: 0, statusCounts: {}, budgetByCurrency: {}, actualByCurrency: {} };
  for (const root of tree) {
    total.activityCount += root.activityCount;
    for (const [s, n] of Object.entries(root.statusCounts)) total.statusCounts[s] = (total.statusCounts[s] || 0) + n;
    for (const [c, n] of Object.entries(root.budgetByCurrency)) total.budgetByCurrency[c] = Math.round(((total.budgetByCurrency[c] || 0) + n) * 100) / 100;
    for (const [c, n] of Object.entries(root.actualByCurrency)) total.actualByCurrency[c] = Math.round(((total.actualByCurrency[c] || 0) + n) * 100) / 100;
  }
  total.varianceByCurrency = varianceOf(total.budgetByCurrency, total.actualByCurrency);
  return {
    tree,
    totals: {
      ...total,
      byLevel: Object.fromEntries(LEVELS.map((l) => [l, items.filter((it) => it.level === l).length])),
      indicators: indicators.length,
    },
  };
}

/** First and last planned month ("2026-06") of an item and everything under it. */
function plannedSpan(node) {
  const months = [];
  const collect = (n) => { months.push(...(n.plannedMonths || [])); (n.children || []).forEach(collect); };
  collect(node);
  if (!months.length) return null;
  months.sort();
  return { start: months[0], end: months[months.length - 1] };
}

const MONEY_RE = new RegExp(`(?:\\b(?:${CURRENCIES.join('|')})|[£€$])\\s?\\d`);
const TEXT_FIELDS = ['title', 'description', 'deliverable', 'partners', 'resources', 'meansOfVerification'];

/**
 * An item without its money, for people who may not see budgets. Budget lines
 * keep only what they are for ("Laptops"); other lines naming an amount go.
 */
function withoutBudget(item) {
  const hideMoney = (text) => String(text).split('\n').flatMap((raw) => {
    const line = clean(raw);
    const m = line.match(BUDGET_LINE_RE);
    if (m && !MONEY_RE.test(m[1])) return [m[1]];
    return MONEY_RE.test(line) ? [] : [raw];
  }).join('\n');
  const out = { ...item, budgetAmount: null, budgetCurrency: null, actualByCurrency: null, lineActuals: null, lineNotes: null };
  for (const key of TEXT_FIELDS) if (item[key]) out[key] = hideMoney(item[key]);
  return out;
}

const ACTIVITY_NAME_LIMIT = 190;
const ACTIVITY_DESCRIPTION_LIMIT = 5000;

/** Logframe status → project activity status (open, reached, closed). */
function activityStatusFor(status) {
  if (status === 'completed') return 'reached';
  return status === 'cancelled' ? 'closed' : 'open';
}

/** Project activity status → logframe status, keeping finer detail already there. */
function itemStatusFor(activityStatus, current) {
  if (activityStatus === 'reached') return 'completed';
  if (activityStatus === 'closed') return current === 'cancelled' ? 'cancelled' : 'completed';
  if (activityStatus === 'delayed') return 'delayed';
  return ['completed', 'cancelled'].includes(current) ? 'on_track' : current;
}

/**
 * The project activity for a logframe activity. Activities are readable by
 * the whole organization, so no amounts go in. A long title is shortened to
 * fit and kept in full at the top of the description.
 */
function activityFromItem(item) {
  const clear = withoutBudget(item);
  const title = clean(clear.title) || `Activity ${item.code}`;
  const long = title.length > ACTIVITY_NAME_LIMIT;
  const name = long ? `${title.slice(0, ACTIVITY_NAME_LIMIT - 1).replace(/\s+\S*$/, '')}…` : title;
  const span = plannedSpan(item);
  const lastDay = (ym) => new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).toISOString().slice(0, 10);
  return {
    activityCode: item.code,
    name,
    description: [long && title, clear.description].filter(Boolean).join('\n\n').slice(0, ACTIVITY_DESCRIPTION_LIMIT) || null,
    sortOrder: item.sortOrder ?? 0,
    status: activityStatusFor(item.status),
    startDate: span ? `${span.start}-01` : null,
    dueDate: span ? lastDay(span.end) : null,
  };
}

module.exports = {
  activityFromItem, activityStatusFor, itemStatusFor,
  withoutBudget,
  plannedSpan,
  LEVELS, LEVEL_LABELS, STATUSES, STATUS_LABELS, CURRENCIES, TEMPLATE_COLUMNS, LIMITS,
  parentCodeOf, compareCodes, normalizeLevel, parseLevelLabel, normalizeStatus, parseIndicators,
  parseMonths, parseBudgetLines, budgetItemKey, budgetLinesWithActuals, validateTemplateRow, planImport, buildTree, summarizeLogframe,
};
