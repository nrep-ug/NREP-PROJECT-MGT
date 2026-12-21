/**
 * Reporting periods for the Clean Cooking pages. One period, chosen next to
 * "Collapse all", applies to every section that has dates.
 *
 * A period is a run of whole months: { from: '2025-06', to: '2025-08' },
 * or exact days picked on the calendar: { from: '2025-06-15', to: '2025-07-20' }.
 * In the address bar and the API it is written "2025-06..2025-08" (or with days).
 *
 * Quarters follow the programme's reporting quarters (billboards are logged
 * on 31 May, 31 August and 30 November): Dec–Feb, Mar–May, Jun–Aug, Sep–Nov.
 *
 * Pure functions, unit tested in tests/cleanCookingPeriod.test.cjs.
 */

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_RE = /^20\d{2}-(0[1-9]|1[0-2])$/;
const DAY_RE = /^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
// A real calendar day (rejects 2025-06-31).
const isDay = (s) => DAY_RE.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
const dayLabel = (d) => `${Number(d.slice(8, 10))} ${MONTH_NAMES[Number(d.slice(5, 7)) - 1]}`;
// Period bounds as days, so months and calendar days compare the same way.
const firstDay = (s) => (s.length === 7 ? `${s}-01` : s);
const lastDay = (s) => (s.length === 7 ? `${s}-31` : s);
const DEFAULT_START = '2024-07';

const monthOf = (date) => (date ? String(date).slice(0, 7) : '');
const toIndex = (month) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
const fromIndex = (i) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;

/** "Jun 2025" */
const monthLabel = (month) => `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

/** "Jun–Aug 2025", "Dec 2024 – Feb 2025", "Jun 2025"; whole years: "2025", "FY 2025/26" (July–June) */
function periodLabel({ from, to }) {
  if (from.length === 10) {
    const [y1, y2] = [from.slice(0, 4), to.slice(0, 4)];
    if (from === to) return `${dayLabel(from)} ${y1}`;
    if (y1 !== y2) return `${dayLabel(from)} ${y1} – ${dayLabel(to)} ${y2}`;
    if (from.slice(0, 7) === to.slice(0, 7)) return `${Number(from.slice(8, 10))}–${dayLabel(to)} ${y1}`;
    return `${dayLabel(from)} – ${dayLabel(to)} ${y1}`;
  }
  const [start, end] = [Number(from.slice(0, 4)), Number(to.slice(0, 4))];
  if (start === end && from.endsWith('-01') && to.endsWith('-12')) return String(start);
  if (end === start + 1 && from.endsWith('-07') && to.endsWith('-06')) return `FY ${start}/${String(end).slice(2)}`;
  if (from === to) return monthLabel(from);
  if (from.slice(0, 4) === to.slice(0, 4)) return `${monthLabel(from).split(' ')[0]}–${monthLabel(to)}`;
  return `${monthLabel(from)} – ${monthLabel(to)}`;
}

const makePeriod = (from, to) => ({ from, to, value: `${from}..${to}`, label: periodLabel({ from, to }) });

/** "2025-06..2025-08" → period, or null when it is not a valid period. */
function parsePeriod(value) {
  const [from, to, extra] = String(value || '').split('..');
  if (extra !== undefined || !from || !to || to < from) return null;
  const months = MONTH_RE.test(from) && MONTH_RE.test(to);
  if (!months && !(isDay(from) && isDay(to))) return null;
  return makePeriod(from, to);
}

/** Every month from `start` to `today`, oldest first: [{ value, label }]. */
function monthOptions(start, today = new Date()) {
  const last = toIndex(today.toISOString().slice(0, 7));
  const first = Math.min(toIndex(MONTH_RE.test(monthOf(start)) ? monthOf(start) : DEFAULT_START), last);
  return Array.from({ length: last - first + 1 }, (_, i) => fromIndex(first + i)).map((m) => ({ value: m, label: monthLabel(m) }));
}

/** Ready-made periods since `start`, newest first, in groups for the dropdown. */
function periodGroups(start, today = new Date()) {
  const months = monthOptions(start, today);
  const first = toIndex(months[0].value);
  const last = toIndex(months[months.length - 1].value);
  // Runs of `length` months that begin in calendar month `anchor` (0 = January).
  const runs = (length, anchor) => {
    const out = [];
    for (let i = first - ((((first - anchor) % length) + length) % length); i <= last; i += length) out.push(makePeriod(fromIndex(i), fromIndex(i + length - 1)));
    return out.reverse();
  };
  return [
    { label: 'Quarters', periods: runs(3, 2) },
    { label: 'Financial years (Jul–Jun)', periods: runs(12, 6) },
    { label: 'Calendar years', periods: runs(12, 0) },
  ];
}

/** Is a dated record in the period? Always true when no period is chosen. */
function inPeriod(date, period) {
  if (!period) return true;
  const d = String(date || '');
  if (d.length >= 10) { const day = d.slice(0, 10); return day >= firstDay(period.from) && day <= lastDay(period.to); }
  const m = monthOf(d);
  return Boolean(m) && m >= monthOf(period.from) && m <= monthOf(period.to);
}

/**
 * Company sales cover a stretch of months ("Apr–Nov 2025") and can't be
 * split, so only records that fall completely inside the period count.
 * Those that only partly overlap are left out and reported in `partly`.
 */
function splitSalesByPeriod(sales = [], period = null) {
  const partly = { records: 0, quantity: 0 };
  if (!period) return { sales, partly };
  const inside = sales.filter((s) => {
    const raw = String(s.periodStart || '').slice(0, 10);
    if (!raw) return false;
    const start = firstDay(raw);
    const end = lastDay(String(s.periodEnd || '').slice(0, 10) || raw);
    const [from, to] = [firstDay(period.from), lastDay(period.to)];
    if (start >= from && end <= to) return true;
    if (start <= to && end >= from) { partly.records += 1; partly.quantity += Number(s.quantity) || 0; }
    return false;
  });
  return { sales: inside, partly };
}

/** Event sales by their date. Company-wide totals (2025/26) have no dates, so they are always kept. */
function marketFiguresIn(figures = [], period = null) {
  return period ? figures.filter((f) => f.figureType === 'company_market_total' || inPeriod(f.eventDate, period)) : figures;
}

/** Two clicks on the calendar, in either order → a period (null if either is invalid). */
function rangeOf(a, b) {
  const [x, y] = [String(a || ''), String(b || '')].sort();
  return parsePeriod(`${x}..${y}`);
}

/**
 * One-click choices for a year on the calendar: the programme's four quarters
 * (Dec–Feb starts in the year before) and the whole year / both financial
 * years that touch it.
 */
function yearChoices(year) {
  const y = Number(year);
  const quarter = (short, from, to) => ({ short, period: parsePeriod(`${from}..${to}`) });
  return {
    quarters: [
      quarter('Dec–Feb', `${y - 1}-12`, `${y}-02`),
      quarter('Mar–May', `${y}-03`, `${y}-05`),
      quarter('Jun–Aug', `${y}-06`, `${y}-08`),
      quarter('Sep–Nov', `${y}-09`, `${y}-11`),
    ],
    years: [
      { short: 'Whole year', period: parsePeriod(`${y}-01..${y}-12`) },
      { short: `FY ${y - 1}/${String(y).slice(2)}`, period: parsePeriod(`${y - 1}-07..${y}-06`) },
      { short: `FY ${y}/${String(y + 1).slice(2)}`, period: parsePeriod(`${y}-07..${y + 1}-06`) },
    ],
  };
}

/** A month as calendar weeks (Monday first), blanks as null: [['2025-06-01' | null, …7], …]. */
function dayGrid(month) {
  const [y, m] = [Number(month.slice(0, 4)), Number(month.slice(5, 7))];
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

module.exports = { dayGrid, inPeriod, MONTH_NAMES, marketFiguresIn, monthOptions, parsePeriod, periodGroups, rangeOf, splitSalesByPeriod, yearChoices };
