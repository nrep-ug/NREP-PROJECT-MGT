const test = require('node:test');
const assert = require('node:assert/strict');
const { MEDIA_PLACEMENTS, audiencePerAiring, summarizeMedia } = require('../lib/cleanCooking/mediaReachFigures');

test('media: 72 placements, counted once each', () => {
  const s = summarizeMedia();
  assert.equal(s.placements, 72);
  assert.deepEqual(s.byMedium, { TV: 12, Radio: 34, Billboard: 26 });
  assert.equal(s.districts, 14);
  assert.equal(s.firstDate, '2024-11-02');
  assert.equal(s.lastDate, '2025-11-30');
  assert.equal(s.byMonth.reduce((n, m) => n + m.TV + m.Radio + m.Billboard, 0), 72);
});

test('media: audience per airing is 48,371,300 x listenership x 40%', () => {
  assert.equal(audiencePerAiring({ medium: 'TV', listenership: 0.44 }), 8513349);
  assert.equal(audiencePerAiring({ medium: 'Radio', listenership: 0.036 }), 696547);
  assert.equal(audiencePerAiring({ medium: 'Billboard', listenership: 1 }), null);
});

test('media: air-time stations exclude billboards, highest audience first', () => {
  const { airTime, stations, billboardSites } = summarizeMedia();
  assert.ok(airTime.every((s) => s.medium !== 'Billboard'));
  assert.equal(airTime.length + billboardSites, stations);
  assert.equal(airTime[0].audiencePerAiring, 8513349);
  const capital = airTime.find((s) => s.station === 'Capital FM');
  assert.equal(capital.placements, 4);
  assert.equal(capital.listenershipMin, 0.11);
  assert.equal(capital.listenershipMax, 0.19);
  assert.equal(airTime.filter((s) => s.station.startsWith('SMART')).length, 1);
});

test('media: every placement is TV, radio or billboard', () => {
  for (const pl of MEDIA_PLACEMENTS) assert.ok(['TV', 'Radio', 'Billboard'].includes(pl.medium), pl.station);
});
