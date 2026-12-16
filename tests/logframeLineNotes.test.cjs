const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanLineNote, lineNotesByItem } = require('../lib/logframe/lineNotes');
const { budgetItemKey } = require('../lib/logframe/logframeDomain');

const item = {
  $id: 'i1',
  level: 'activity',
  budgetCurrency: 'GBP',
  budgetAmount: 30192,
  resources: 'Perdiem for Associates: GBP 20,160 (COA 55102)\nAccomodation for Associates: GBP 10,032 (COA 55102)',
};

test('notes are grouped by activity, then by budget line key', () => {
  const notes = [
    { itemId: 'i1', lineKey: 'biaaaa0001', status: 'delayed', comment: 'Waiting on the venue', updatedByName: 'A. Person', $updatedAt: '2026-12-16T10:00:00.000Z' },
    { itemId: 'i2', lineKey: 'bibbbb0002', status: 'completed', comment: '' },
  ];
  const out = lineNotesByItem(notes);
  assert.deepEqual(Object.keys(out).sort(), ['i1', 'i2']);
  assert.equal(out.i1.biaaaa0001.status, 'delayed');
  assert.equal(out.i1.biaaaa0001.comment, 'Waiting on the venue');
  assert.equal(out.i1.biaaaa0001.updatedByName, 'A. Person');
  assert.equal(out.i1.biaaaa0001.updatedAt, '2026-12-16T10:00:00.000Z');
});

test('a note must name one of the activity\'s budget lines', () => {
  const lines = require('../lib/logframe/logframeDomain').parseBudgetLines(item);
  assert.ok(lines.length >= 1, 'fixture has budget lines');
  const key = budgetItemKey(lines[0].detail);
  assert.deepEqual(cleanLineNote(item, { key, status: 'on_track', comment: '  paid half  ' }), { lineKey: key, status: 'on_track', comment: 'paid half' });
  assert.throws(() => cleanLineNote(item, { key: 'binotaline', status: 'on_track' }), /budget line/);
});

test('status must be a logframe status; comment is trimmed and capped', () => {
  const key = budgetItemKey(require('../lib/logframe/logframeDomain').parseBudgetLines(item)[0].detail);
  assert.throws(() => cleanLineNote(item, { key, status: 'finished-ish' }), /status/);
  const long = 'x'.repeat(1500);
  assert.equal(cleanLineNote(item, { key, comment: long }).comment.length, 1000);
  // Leaving status out keeps it unset (the activity's status shows instead).
  assert.equal(cleanLineNote(item, { key, comment: 'ok' }).status, null);
});

test('only activities have budget lines', () => {
  assert.throws(() => cleanLineNote({ ...item, level: 'output' }, { key: 'x', status: 'on_track' }), /activity/);
});
