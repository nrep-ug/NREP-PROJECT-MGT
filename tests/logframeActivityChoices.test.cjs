const test = require('node:test');
const assert = require('node:assert/strict');
const { activityChoices, placeOf } = require('../lib/logframe/activityChoices');

const items = [
  { code: '2', level: 'pathway', title: 'Phase' },
  { code: '2.4', parentCode: '2', level: 'outcome', title: 'Cultural norms shift' },
  { code: '2.4.2', parentCode: '2.4', level: 'output', title: 'Media' },
  { code: '2.4.1', parentCode: '2.4', level: 'output', title: 'Events' },
  { code: '2.4.1.10', parentCode: '2.4.1', level: 'activity', title: 'Tenth' },
  { code: '2.4.1.1', parentCode: '2.4.1', level: 'activity', title: 'Cultural events' },
  { code: '2.4.2.1', parentCode: '2.4.2', level: 'activity', title: 'Radio' },
  { code: '2.4.9', parentCode: '2.4', level: 'activity', title: 'No output' },
  { code: '1.1', parentCode: '1', level: 'outcome', title: 'First' },
  { code: '1.1.1.1', parentCode: '1.1.1', level: 'activity', title: 'Orphan under a missing output' },
];

test('activities are grouped outcome → output → activity, in code order', () => {
  const choices = activityChoices(items);
  assert.deepEqual(choices.map((o) => o.code), ['2.4', '']); // 1.1.1 is missing, so the orphan can't be placed under 1.1
  const outcome = choices[0];
  assert.deepEqual(outcome.outputs.map((p) => p.code), ['2.4.1', '2.4.2', '']);
  assert.deepEqual(outcome.outputs[0].activities.map((a) => a.code), ['2.4.1.1', '2.4.1.10']);
  assert.equal(outcome.outputs[2].title, 'Directly under the outcome');
});

test('a chosen activity can be found again', () => {
  const choices = activityChoices(items);
  assert.deepEqual(placeOf(choices, '2.4.1.1'), { outcome: '2.4', output: '2.4.1' });
  assert.deepEqual(placeOf(choices, '2.4.9'), { outcome: '2.4', output: '' });
  assert.equal(placeOf(choices, '9.9'), null);
});
