/**
 * Calendar maths for the date dialog (components/ui/DateDialog.js).
 * Dates are 'YYYY-MM-DD' strings; months are 1–12; weeks start on Monday.
 *
 * Pure functions, unit tested in tests/calendarDays.test.cjs.
 */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = (n) => String(n).padStart(2, '0');
const daysIn = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** The month as weeks of 7 cells, Monday first; days outside the month are null. */
function mondayWeeks(year, month) {
  const lead = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7; // Monday = 0
  const cells = [...Array(lead).fill(null), ...Array.from({ length: daysIn(year, month) }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

/** '2002-01-26' → '26 Jan 2002'. */
function formatDay(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1].slice(0, 3)} ${m[1]}` : '';
}

/** 'January 2002'. */
const monthTitle = (year, month) => `${MONTHS[month - 1]} ${year}`;

const isoOf = (year, month, day) => `${year}-${pad(month)}-${pad(day)}`;

/** A typed date (day/month/year, or YYYY-MM-DD) as 'YYYY-MM-DD', or null when it is not a real date. */
function parseTypedDay(text) {
  const s = String(text || '').trim();
  let y, m, d;
  let hit = /^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4})$/.exec(s);
  if (hit) [d, m, y] = [Number(hit[1]), Number(hit[2]), Number(hit[3])];
  else if ((hit = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) [y, m, d] = [Number(hit[1]), Number(hit[2]), Number(hit[3])];
  else return null;
  if (m < 1 || m > 12 || d < 1 || d > daysIn(y, m)) return null;
  return isoOf(y, m, d);
}

/** The month `by` months away. */
function shiftMonth(year, month, by) {
  const i = year * 12 + (month - 1) + by;
  return { year: Math.floor(i / 12), month: (i % 12) + 1 };
}

/** Every year from the first date's to the last date's. */
function yearsBetween(minIso, maxIso) {
  const a = Number(String(minIso).slice(0, 4)), b = Number(String(maxIso).slice(0, 4));
  return Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
}

module.exports = { MONTHS, formatDay, isoOf, monthTitle, mondayWeeks, parseTypedDay, shiftMonth, yearsBetween };
