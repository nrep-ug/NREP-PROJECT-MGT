/**
 * Reporting periods for the Clean Cooking pages. One period, chosen next to
 * "Collapse all", applies to every section that has dates.
 *
 * A period is a run of whole months: { from: '2025-06', to: '2025-08' }.
 * In the address bar and the API it is written "2025-06..2025-08".
 *
 * Quarters follow the programme's reporting quarters (billboards are logged
 * on 31 May, 31 August and 30 November): Dec–Feb, Mar–May, Jun–Aug, Sep–Nov.
 *
 * Pure functions, unit tested in tests/cleanCookingPeriod.test.cjs.
 */

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_RE = /^20\d{2}-(0[1-9]|1[0-2])$/;
const DEFAULT_START = '2024-07';

const monthOf = (date) => (date ? String(date).slice(0, 7) : '');
const toIndex = (month) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
const fromIndex = (i) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;

/** "Jun 2025" */
const monthLabel = (month) => `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

/** "Jun–Aug 2025", "Dec 2024 – Feb 2025", "Jun 2025"; whole years: "2025", "FY 2025/26" (July–June) */
function periodLabel({ from, to }) {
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
  if (extra !== undefined || !MONTH_RE.test(from || '') || !MONTH_RE.test(to || '') || to < from) return null;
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
  const m = monthOf(date);
  return Boolean(m) && m >= period.from && m <= period.to;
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
    const start = monthOf(s.periodStart);
    const end = monthOf(s.periodEnd) || start;
    if (!start) return false;
    if (start >= period.from && end <= period.to) return true;
    if (start <= period.to && end >= period.from) { partly.records += 1; partly.quantity += Number(s.quantity) || 0; }
    return false;
  });
  return { sales: inside, partly };
}

/** Event sales by their date. Company-wide totals (2025/26) have no dates, so they are always kept. */
function marketFiguresIn(figures = [], period = null) {
  return period ? figures.filter((f) => f.figureType === 'company_market_total' || inPeriod(f.eventDate, period)) : figures;
}

module.exports = { inPeriod, marketFiguresIn, monthOptions, parsePeriod, periodGroups, splitSalesByPeriod };
