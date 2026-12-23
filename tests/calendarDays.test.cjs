const test = require('node:test');
const assert = require('node:assert/strict');
const { mondayWeeks, formatDay, parseTypedDay, monthTitle, shiftMonth, yearsBetween } = require('../lib/calendarDays');

test('calendar: weeks start on Monday, like the phone picker', () => {
  // January 2002 starts on a Tuesday and has 31 days.
  const weeks = mondayWeeks(2002, 1);
  assert.deepEqual(weeks[0], [null, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(weeks[3], [21, 22, 23, 24, 25, 26, 27]);
  assert.deepEqual(weeks[4], [28, 29, 30, 31, null, null, null]);
  assert.equal(weeks.length, 5);
  // A month starting on Sunday puts day 1 last in the first week.
  assert.deepEqual(mondayWeeks(2026, 11)[0], [null, null, null, null, null, null, 1]);
  // February in a leap year.
  assert.equal(mondayWeeks(2024, 2).flat().filter(Boolean).length, 29);
});

test('calendar: dates read like "26 Jan 2002", months like "January 2002"', () => {
  assert.equal(formatDay('2002-01-26'), '26 Jan 2002');
  assert.equal(formatDay(''), '');
  assert.equal(monthTitle(2002, 1), 'January 2002');
});

test('calendar: a typed date is day/month/year; impossible dates are refused', () => {
  assert.equal(parseTypedDay('26/01/2002'), '2002-01-26');
  assert.equal(parseTypedDay('5-3-2026'), '2026-03-05');
  assert.equal(parseTypedDay('2026-03-05'), '2026-03-05');
  assert.equal(parseTypedDay('31/02/2026'), null);
  assert.equal(parseTypedDay('hello'), null);
});

test('calendar: arrows move across years; the year list runs between the limits', () => {
  assert.deepEqual(shiftMonth(2026, 12, 1), { year: 2027, month: 1 });
  assert.deepEqual(shiftMonth(2026, 1, -1), { year: 2025, month: 12 });
  assert.deepEqual(yearsBetween('2023-06-01', '2026-12-23'), [2023, 2024, 2025, 2026]);
});
