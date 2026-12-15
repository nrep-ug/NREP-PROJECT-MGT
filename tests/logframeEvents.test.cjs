const test = require('node:test');
const assert = require('node:assert/strict');
const { eventsByItem } = require('../lib/logframe/events');

test('events sit under the logframe activity they name, by code or by linked activity', () => {
  const items = [
    { $id: 'i1', level: 'activity', code: '2.4.1.1', activityId: 'lf_i1' },
    { $id: 'i2', level: 'activity', code: '2.5.1.1' },
    { $id: 'o', level: 'output', code: '2.4.1' },
  ];
  const events = [
    { $id: 'e2', logframeCode: '2.4.1.1', source: 'third_party', eventName: 'Kyabazinga Coronation', activityDate: '2026-09-19', district: 'Mayuge', total: 900 },
    { $id: 'e1', activityId: 'lf_i1', source: 'nrep', engagementType: 'awareness_outreach', venue: 'Kalemere Palace', activityDate: '2026-03-01', district: 'Nakasongola', total: 120 },
    { $id: 'e3', logframeCode: '9.9.9.9', activityDate: '2026-01-01', total: 5 },
    { $id: 'e4', activityDate: '2026-01-01', total: 5 },
  ];
  const out = eventsByItem({ items, events });
  assert.deepEqual(out.i1.map((e) => e.$id), ['e1', 'e2'], 'oldest first');
  assert.equal(out.i1[0].title, 'Behaviour change awareness outreach, Kalemere Palace');
  assert.equal(out.i1[1].partner, true);
  assert.equal(out.i1[1].people, 900);
  assert.equal(out.i2, undefined);
});
