const test = require('node:test');
const assert = require('node:assert/strict');
const { MEDIA_PLACEMENTS, summarizeMedia } = require('../lib/cleanCooking/mediaReachFigures');

const station = (name) => summarizeMedia().airTime.concat(summarizeMedia().billboards).find((s) => s.station === name);

test('media: 72 placements, as in the tracker', () => {
  const s = summarizeMedia();
  assert.equal(s.placements, 72);
  assert.deepEqual(s.byMedium, { TV: 12, Radio: 34, Billboard: 26 });
  assert.equal(s.districts, 14);
  assert.equal(s.byMonth.reduce((n, m) => n + m.TV + m.Radio + m.Billboard, 0), 72);
});

test('media: a station sums its engagements, using the sheet\'s Total Reach', () => {
  assert.deepEqual([station('CBS').placements, station('CBS').totalReach], [4, 2786188]);
  assert.deepEqual([station('Centenary FM').placements, station('Centenary FM').totalReach], [1, 256485]);
  assert.deepEqual([station('NTV Peoples Parliament').placements, station('NTV Peoples Parliament').totalReach], [5, 33859910]);
  assert.equal(station('Capital FM').totalReach, 1179443);
  assert.ok(station('CBS').totalReach > station('Centenary FM').totalReach);
  assert.equal(station('Centenary FM').listenership, 0.013256);
});

test('media: totals match the sheet\'s total row (rounded per row)', () => {
  const s = summarizeMedia();
  assert.ok(Math.abs(s.totalReach - 90730651) < 10, String(s.totalReach));
  assert.ok(Math.abs(s.uniqueReach - 30243550) < 10, String(s.uniqueReach));
  for (const pl of MEDIA_PLACEMENTS) {
    assert.ok(Math.abs(pl.totalReach - 48371300 * pl.listenership * 0.4) <= 20, `${pl.date} ${pl.station}`);
  }
});
