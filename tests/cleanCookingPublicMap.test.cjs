const test = require('node:test');
const assert = require('node:assert/strict');
const { districtByName, countiesIn, subcountiesIn } = require('../lib/cleanCooking/adminUnits');
const { publicEvent, publicMapData } = require('../lib/cleanCooking/publicMap');

const subs = subcountiesIn(countiesIn(districtByName('Nakasongola').code)[0].code);
const lwampanga = subs.find((s) => s.name === 'Lwampanga');
const kakooge = subs.find((s) => s.name === 'Kakooge');
const event = {
  $id: 'e1', projectId: 'p', publicMap: true, subcountyCode: lwampanga.code, district: 'Nakasongola', activityDate: '2026-12-10',
  engagementType: 'awareness_outreach', engagementOther: null, eventName: 'Secret launch', venue: 'Palace', responsiblePerson: 'Someone',
  description: 'x', reviewNotes: 'n', createdBy: 'u1', total: 1785, male: 1052, female: 733, refugee: 3, disabilityYes: 33, age18to24: 486, notRecorded: [],
};

test('public map: only published events with an official sub-county', () => {
  assert.equal(publicEvent({ ...event, publicMap: false }), null);
  assert.equal(publicEvent({ ...event, subcountyCode: null, placeOther: 'Somewhere' }), null);
  assert.equal(publicEvent({ ...event, subcountyCode: 'UGA.999' }), null);
  assert.ok(publicEvent(event));
});

test('public map: an event shows type, month, place and people — nothing personal', () => {
  const out = publicEvent(event);
  assert.deepEqual(Object.keys(out).sort(), ['county', 'district', 'female', 'id', 'lat', 'lon', 'male', 'month', 'people', 'region', 'subcounty', 'subcountyCode', 'type', 'typeLabel'].sort());
  assert.equal(out.typeLabel, 'Behaviour change awareness outreach');
  assert.equal(out.month, '2026-12');
  assert.equal(out.subcounty, 'Lwampanga');
  assert.equal(out.people, 1785);
  assert.equal(out.female, 733);
  assert.equal(publicEvent({ ...event, engagementType: 'other', engagementOther: 'Visit to Mrs X' }).typeLabel, 'Other');
  assert.equal(publicEvent({ ...event, notRecorded: ['sex'] }).female, null);
});

test('public map: events group into one pin per sub-county, newest first, with totals', () => {
  const data = publicMapData([
    event,
    { ...event, $id: 'e2', activityDate: '2025-03-20', total: 237, male: 123, female: 114 },
    { ...event, $id: 'e3', subcountyCode: kakooge.code, total: 40, male: 20, female: 20 },
    { ...event, $id: 'e4', publicMap: false },
  ]);
  assert.equal(data.totals.events, 3);
  assert.equal(data.totals.people, 1785 + 237 + 40);
  assert.equal(data.totals.subcounties, 2);
  assert.equal(data.totals.districts, 1);
  const pin = data.pins.find((p) => p.subcounty === 'Lwampanga');
  assert.equal(pin.people, 1785 + 237);
  assert.deepEqual(pin.events.map((e) => e.id), ['e1', 'e2']);
  assert.deepEqual(data.years, ['2026', '2025']);
});
