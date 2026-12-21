const test = require('node:test');
const assert = require('node:assert/strict');
const { reportFolderPath, reportTitle } = require('../lib/logframe/reportFolders');

const items = [
  { code: '0', level: 'goal' },
  { code: '2', level: 'outcome', parentCode: '0' },
  { code: '2.1', level: 'output', parentCode: '2' },
  { code: '2.1.3', level: 'activity', parentCode: '2.1' },
  { code: '3', level: 'outcome', levelLabel: 'Outcome Area' },
  { code: '3.1.1', level: 'activity', parentCode: '3.1' },
];

test('a report is filed under its outcome, output and activity', () => {
  assert.deepEqual(reportFolderPath(items, '2.1.3'), ['Reports', 'Outcome 2', 'Output 2.1', 'Activity 2.1.3']);
  assert.deepEqual(reportFolderPath(items, '2.1'), ['Reports', 'Outcome 2', 'Output 2.1']);
  assert.deepEqual(reportFolderPath(items, ' 2.1.3. '), ['Reports', 'Outcome 2', 'Output 2.1', 'Activity 2.1.3']);
  assert.deepEqual(reportFolderPath(items, '0'), ['Reports'], 'goal-level reports sit in Reports');
});

test("the logframe's own level names; a missing parent still files the item", () => {
  assert.deepEqual(reportFolderPath(items, '3'), ['Reports', 'Outcome Area 3']);
  assert.deepEqual(reportFolderPath(items, '3.1.1'), ['Reports', 'Activity 3.1.1']);
});

test('no code, or a code not in the logframe, is refused', () => {
  assert.throws(() => reportFolderPath(items, ''), /Choose the logframe code/);
  assert.throws(() => reportFolderPath(items, '9.9'), /no 9.9 in this project/);
});

test('report titles start with their code once', () => {
  assert.equal(reportTitle('2.1.3', 'Quarterly report'), '2.1.3 – Quarterly report');
  assert.equal(reportTitle('2.1.3', '2.1.3 Quarterly report'), '2.1.3 Quarterly report');
  assert.equal(reportTitle('', 'Notes'), 'Notes');
});
