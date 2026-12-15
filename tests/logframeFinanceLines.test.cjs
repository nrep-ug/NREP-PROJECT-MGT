const test = require('node:test');
const assert = require('node:assert/strict');
const { financeLinesByItem } = require('../lib/logframe/financeLines');

test('each logframe activity finds its project activity and live Finance budget line', () => {
  const items = [
    { $id: 'a', level: 'activity', code: '1.1.1.1' },
    { $id: 'b', level: 'activity', code: '1.1.1.2' },
    { $id: 'c', level: 'activity', code: '1.1.1.3' },
    { $id: 'o', level: 'output', code: '1.1.1' },
  ];
  const activities = [
    { $id: 'lf_a', logframeItemId: 'a', activityCode: '1.1.1.1' },
    { $id: 'old', activityCode: '1.1.1.2' },
  ];
  const budgetLines = [
    { $id: 'r', activityId: 'lf_a', status: 'rejected' },
    { $id: 'l1', activityId: 'lf_a', status: 'approved' },
    { $id: 'l2', activityId: 'old', status: 'draft' },
  ];
  const found = financeLinesByItem({ items, activities, budgetLines });
  assert.equal(found.a.line.$id, 'l1');
  assert.equal(found.b.activity.$id, 'old', 'matched by code when not linked');
  assert.equal(found.b.line.$id, 'l2');
  assert.deepEqual(found.c, { activity: null, line: null });
  assert.equal(found.o, undefined);
});
