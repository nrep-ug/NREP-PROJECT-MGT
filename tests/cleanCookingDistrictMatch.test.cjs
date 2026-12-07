const test = require('node:test');
const assert = require('node:assert/strict');
const { makeDistrictMatcher, placeOnDistricts } = require('../lib/cleanCooking/districtMatch');
const { districts } = require('../lib/cleanCooking/ugandaDistricts.json');

const NAMES = districts.map((d) => d.name);

test('the shapes cover all 135 districts (2020)', () => {
  assert.equal(NAMES.length, 135);
  assert.ok(districts.every((d) => d.polygons.length && d.polygons[0][0].length >= 4));
});

test('log spellings and cities map onto official districts', () => {
  const match = makeDistrictMatcher(NAMES);
  assert.equal(match('Fort Portal'), 'Kabarole');
  assert.equal(match('Nakasogola'), 'Nakasongola');
  assert.equal(match('Luweero'), 'Luwero');
  assert.equal(match('Lira City'), 'Lira');
  assert.equal(match('kampala'), 'Kampala');
  assert.equal(match('Somewhere'), null);
});

test('rows are summed per district; unknown names are listed, not dropped silently', () => {
  const { reached, unplaced } = placeOnDistricts([
    { district: 'Fort Portal', people: 10, events: 1 }, { district: 'Kabarole', people: 5, events: 2 }, { district: 'Atlantis', people: 3, events: 1 },
  ], NAMES);
  assert.deepEqual(reached.get('Kabarole'), { people: 15, events: 3, names: ['Fort Portal', 'Kabarole'] });
  assert.equal(unplaced.length, 1);
});
