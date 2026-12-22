const test = require('node:test');
const assert = require('node:assert/strict');
const { REGIONS, countiesIn, districtByName, districtsIn, placeOf, subcountiesIn } = require('../lib/cleanCooking/adminUnits');

test('admin units: four regions, each with its districts', () => {
  assert.deepEqual(REGIONS.map((r) => r.name), ['Central', 'Eastern', 'Northern', 'Western']);
  const central = REGIONS.find((r) => r.name === 'Central');
  assert.ok(districtsIn(central.code).some((d) => d.name === 'Nakasongola'));
  assert.ok(!districtsIn(central.code).some((d) => d.name === 'Gulu'));
  assert.deepEqual(districtsIn('nope'), []);
});

test('admin units: drill down from Nakasongola to its sub-counties', () => {
  const district = districtByName('nakasongola');
  assert.equal(district.name, 'Nakasongola');
  const counties = countiesIn(district.code);
  assert.deepEqual(counties.map((c) => c.name), ['Buruli']);
  const subs = subcountiesIn(counties[0].code).map((s) => s.name);
  assert.ok(subs.includes('Lwampanga'));
  assert.ok(subs.includes('Kakooge Town Council'));
});

test('admin units: a sub-county code gives the whole place and a point in Uganda', () => {
  const sub = subcountiesIn(countiesIn(districtByName('Nakasongola').code)[0].code).find((s) => s.name === 'Lwampanga');
  const place = placeOf(sub.code);
  assert.equal(place.region, 'Central');
  assert.equal(place.district, 'Nakasongola');
  assert.equal(place.county, 'Buruli');
  assert.equal(place.subcounty, 'Lwampanga');
  assert.ok(place.lat > -1.5 && place.lat < 4.3 && place.lon > 29.5 && place.lon < 35.1);
  assert.equal(placeOf('UGA.999'), null);
  assert.equal(placeOf(''), null);
});
