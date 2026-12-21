const test = require('node:test');
const assert = require('node:assert/strict');
const { inPeriod, marketFiguresIn, monthOptions, parsePeriod, periodGroups, splitSalesByPeriod } = require('../lib/cleanCooking/period');
const { MEDIA_PLACEMENTS, summarizeMedia } = require('../lib/cleanCooking/mediaReachFigures');

const TODAY = new Date('2026-12-14T09:00:00Z');
const group = (label, start = '2024-07-01') => periodGroups(start, TODAY).find((g) => g.label.startsWith(label)).periods;

test('periods: labels read the way people write them', () => {
  assert.equal(parsePeriod('2025-06..2025-08').label, 'Jun–Aug 2025');
  assert.equal(parsePeriod('2024-12..2025-02').label, 'Dec 2024 – Feb 2025');
  assert.equal(parsePeriod('2025-06..2025-06').label, 'Jun 2025');
  assert.equal(parsePeriod('2025-01..2025-12').label, '2025');
  assert.equal(parsePeriod('2025-07..2026-06').label, 'FY 2025/26');
});

test('periods: anything malformed is refused', () => {
  for (const bad of ['', null, '2025-06', '2025-13..2025-14', '2025-08..2025-06', '2025-06..2025-08..2025-09', 'x..y']) assert.equal(parsePeriod(bad), null);
});

test('quarters: Dec–Feb, Mar–May, Jun–Aug, Sep–Nov, newest first, no gaps', () => {
  const quarters = group('Quarters');
  assert.equal(quarters[0].label, 'Dec 2026 – Feb 2027');
  assert.equal(quarters[quarters.length - 1].label, 'Jun–Aug 2024');
  assert.ok(quarters.some((q) => q.label === 'Jun–Aug 2025'));
  for (const q of quarters) assert.ok(['12', '03', '06', '09'].includes(q.from.slice(5)));
  assert.equal(quarters.length, 11);
});

test('years: financial (July–June) and calendar', () => {
  assert.deepEqual(group('Financial').map((p) => p.value), ['2026-07..2027-06', '2025-07..2026-06', '2024-07..2025-06']);
  assert.deepEqual(group('Calendar').map((p) => p.value), ['2026-01..2026-12', '2025-01..2025-12', '2024-01..2024-12']);
});

test('months: from the project start to this month; a missing or future start still works', () => {
  const months = monthOptions('2024-07-01', TODAY);
  assert.equal(months[0].label, 'Jul 2024');
  assert.equal(months[months.length - 1].value, '2026-12');
  assert.equal(monthOptions(null, TODAY)[0].value, '2024-07');
  assert.equal(monthOptions('2030-01-01', TODAY).length, 1);
});

test('records: first and last day of the period count, undated records do not', () => {
  const p = parsePeriod('2025-06..2025-08');
  assert.equal(inPeriod('2025-06-01', p), true);
  assert.equal(inPeriod('2025-08-31T00:00:00.000+00:00', p), true);
  assert.equal(inPeriod('2025-09-01', p), false);
  assert.equal(inPeriod(null, p), false);
  assert.equal(inPeriod(null, null), true);
});

test('company sales: only records wholly inside count; partial ones are reported, not split', () => {
  const sales = [
    { periodStart: '2025-04-01T00:00:00Z', periodEnd: '2025-11-30T23:59:59Z', quantity: 100 },
    { periodStart: '2025-09-01T00:00:00Z', periodEnd: '2025-11-30T23:59:59Z', quantity: 20 },
    { periodStart: '2025-01-01T00:00:00Z', periodEnd: '2025-03-31T23:59:59Z', quantity: 7 },
  ];
  const r = splitSalesByPeriod(sales, parsePeriod('2025-09..2025-11'));
  assert.deepEqual(r.sales.map((s) => s.quantity), [20]);
  assert.deepEqual(r.partly, { records: 1, quantity: 100 });
  assert.equal(splitSalesByPeriod(sales, null).sales.length, 3);
});

test('market figures: events by date, undated company totals kept', () => {
  const figures = [
    { figureType: 'company_market_total' },
    { figureType: 'event_product_count', eventDate: '2025-06-11T00:00:00.000+00:00' },
    { figureType: 'event_product_count', eventDate: '2025-01-28T00:00:00.000+00:00' },
  ];
  assert.equal(marketFiguresIn(figures, parsePeriod('2025-06..2025-08')).length, 2);
});

test('media: every placement falls in exactly one quarter, so the quarters add up to the whole', () => {
  const total = group('Quarters').reduce((n, q) => n + summarizeMedia(MEDIA_PLACEMENTS.filter((m) => inPeriod(m.date, q))).totalReach, 0);
  assert.equal(total, summarizeMedia().totalReach);
});

test('calendar periods: exact days from the date picker', () => {
  const p = parsePeriod('2025-06-15..2025-07-20');
  assert.equal(p.label, '15 Jun – 20 Jul 2025');
  assert.equal(parsePeriod('2025-06-03..2025-06-09').label, '3–9 Jun 2025');
  assert.equal(parsePeriod('2025-12-20..2026-01-05').label, '20 Dec 2025 – 5 Jan 2026');
  assert.equal(parsePeriod('2025-06-05..2025-06-05').label, '5 Jun 2025');
  assert.ok(inPeriod('2025-06-15', p));
  assert.ok(inPeriod('2025-07-20T10:00:00.000Z', p));
  assert.ok(!inPeriod('2025-06-14', p));
  assert.ok(!inPeriod('2025-07-21', p));
  assert.equal(parsePeriod('2025-07-20..2025-06-15'), null, 'end before start');
  assert.equal(parsePeriod('2025-06-31..2025-07-02'), null, 'no such day');
  assert.equal(parsePeriod('2025-06..2025-07-02'), null, 'months and days not mixed');
  // Company sales: only records completely inside the days count.
  const sales = [
    { periodStart: '2025-06-20', periodEnd: '2025-07-10', quantity: 5 },
    { periodStart: '2025-06-01', periodEnd: '2025-07-10', quantity: 7 },
  ];
  const { sales: inside, partly } = splitSalesByPeriod(sales, p);
  assert.equal(inside.length, 1);
  assert.deepEqual(partly, { records: 1, quantity: 7 });
});

test('calendar picker: quick choices for a year', () => {
  const { yearChoices } = require('../lib/cleanCooking/period');
  const q = yearChoices(2025);
  assert.deepEqual(q.quarters.map((c) => c.short), ['Dec–Feb', 'Mar–May', 'Jun–Aug', 'Sep–Nov']);
  assert.equal(q.quarters[0].period.label, 'Dec 2024 – Feb 2025');
  assert.equal(q.quarters[2].period.value, '2025-06..2025-08');
  assert.deepEqual(q.years.map((c) => c.period.label), ['2025', 'FY 2024/25', 'FY 2025/26']);
});

test('calendar picker: two clicks in any order make a range', () => {
  const { rangeOf } = require('../lib/cleanCooking/period');
  assert.equal(rangeOf('2025-08', '2025-03').label, 'Mar–Aug 2025');
  assert.equal(rangeOf('2025-06', '2025-06').label, 'Jun 2025');
  assert.equal(rangeOf('2025-07-20', '2025-06-15').label, '15 Jun – 20 Jul 2025');
  assert.equal(rangeOf('2025-06', 'bad'), null);
});

test('calendar picker: day grid starts on Monday with blanks before the 1st', () => {
  const { dayGrid } = require('../lib/cleanCooking/period');
  const weeks = dayGrid('2025-06'); // 1 June 2025 is a Sunday
  assert.equal(weeks[0].length, 7);
  assert.deepEqual(weeks[0].slice(0, 7), [null, null, null, null, null, null, '2025-06-01']);
  assert.equal(weeks.flat().filter(Boolean).length, 30);
  assert.equal(weeks.at(-1).filter(Boolean).at(-1), '2025-06-30');
  assert.ok(weeks.every((w) => w.length === 7));
});
