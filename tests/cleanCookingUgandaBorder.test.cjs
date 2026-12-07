const test = require('node:test');
const assert = require('node:assert/strict');
const { UGANDA_BORDER, UGANDA_BOUNDS, insideUganda } = require('../lib/cleanCooking/ugandaBorder');
const { MAP_SITES } = require('../lib/cleanCooking/mapSites');
const { TRAINING_BY_LOCATION } = require('../lib/cleanCooking/trainingFigures');

test('border is a usable [lat, lng] ring and the bounds wrap it', () => {
  assert.ok(UGANDA_BORDER.length > 500);
  for (const [lat, lng] of UGANDA_BORDER) {
    assert.ok(lat >= UGANDA_BOUNDS[0][0] && lat <= UGANDA_BOUNDS[1][0]);
    assert.ok(lng >= UGANDA_BOUNDS[0][1] && lng <= UGANDA_BOUNDS[1][1]);
  }
});

test('every hub site and training town is inside Uganda', () => {
  for (const s of MAP_SITES) assert.ok(insideUganda(s.lat, s.lng), s.id);
  for (const r of TRAINING_BY_LOCATION) assert.ok(insideUganda(r.lat, r.lng), r.location);
});

test('neighbouring towns are outside', () => {
  assert.equal(insideUganda(4.85, 31.58), false); // Juba
  assert.equal(insideUganda(-0.09, 34.77), false); // Kisumu
  assert.equal(insideUganda(-1.68, 29.22), false); // Goma
});
