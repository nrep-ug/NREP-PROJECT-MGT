const test = require('node:test');
const assert = require('node:assert/strict');
const { prepare } = require('../scripts/import-participant-log.js');

const row = {
  importKey: 'kobo-1', source: 'nrep', engagementType: 'awareness_outreach', activityDate: '2025-09-24', district: 'Kyotera',
  total: 103, male: 66, female: 37, age18to24: 16, age25to35: 30, age36plus: 57,
  ugandan: 103, refugee: 0, foreigner: 0, disabilityYes: 7, disabilityNo: 96,
};

test('a clean row imports as checked', () => {
  const { record, problems } = prepare(row);
  assert.equal(problems.length, 0);
  assert.equal(record.reviewStatus, 'ok');
  assert.deepEqual(record.notRecorded, []);
});

test('reported numbers are kept; a breakdown that does not add up is set aside and flagged', () => {
  const { record } = prepare({ ...row, male: 65 });
  assert.equal(record.male, 65);
  assert.ok(record.notRecorded.includes('sex'));
  assert.equal(record.reviewStatus, 'needs_review');
  assert.match(record.reviewNotes, /Male \+ female add up to 102, not 103/);
});

test('disability: blank is "not recorded"; yes + no must match the total', () => {
  assert.ok(prepare({ ...row, disabilityYes: 0, disabilityNo: 0 }).record.notRecorded.includes('disability'));
  const rec = prepare({ ...row, disabilityYes: 1480, disabilityNo: 1478, total: 1480, male: 623, female: 857, age18to24: 400, age25to35: 500, age36plus: 580, ugandan: 1480 }).record;
  assert.ok(rec.notRecorded.includes('disability'));
});

test('an estimated age split is noted but not flagged', () => {
  const { record } = prepare({ ...row, ageSplitEstimated: true });
  assert.equal(record.reviewStatus, 'ok');
  assert.match(record.reviewNotes, /estimated/);
});

test('a wrong refugee men/women split is dropped, nationality totals kept', () => {
  const { record } = prepare({ ...row, ugandan: 89, refugee: 14, maleRefugee: 10, femaleRefugee: 5 });
  assert.equal(record.maleRefugee, null);
  assert.equal(record.refugee, 14);
  assert.ok(!record.notRecorded.includes('nationality'));
  assert.equal(record.reviewStatus, 'needs_review');
});

test('imports keep the KoBo submission date and are not linked to an activity', () => {
  const { record } = prepare({ ...row, recordedOn: '2025-09-25' });
  assert.equal(record.recordedOn, '2025-09-25');
  assert.equal(record.activityId, null);
  assert.equal(prepare(row).record.recordedOn, null);
});

test('an event span that does not contain the activity date is left out and flagged', () => {
  const kept = prepare({ ...row, startDate: '2025-09-23', endDate: '2025-09-25' }).record;
  assert.deepEqual([kept.startDate, kept.endDate, kept.reviewStatus], ['2025-09-23', '2025-09-25', 'ok']);
  const { record } = prepare({ ...row, startDate: '2025-09-28', endDate: '2025-09-28' });
  assert.equal(record.startDate, null);
  assert.equal(record.reviewStatus, 'needs_review');
  assert.match(record.reviewNotes, /don't include the activity date/);
});
