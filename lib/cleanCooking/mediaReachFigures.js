/**
 * BCCeC media placements (indirect reach), from the BCCeC Master Tracker
 * "Indirect Reach Data" sheet (export of 9 December 2026), Phase 1:
 * November 2024 – November 2025.
 *
 * Shown as PLACEMENTS, not people. With the population covered set to
 * 48,371,300 for every station and billboard (project decision), summing the
 * tracker's reach gives 733 million (5x Uganda's population), so the
 * dashboard never shows a total of people reached by media, and media reach
 * is never added to people reached directly.
 *
 * Audience per airing = population covered x listenership x 40% campaign
 * reach. The 40% is fixed for every channel. Billboards have no listenership
 * figure, so no audience is shown for them.
 *
 * Stored as reported. Open points for M&E:
 *   - Dembe FM (10 Sep 2025) is filed under TV but is a radio advert.
 *   - The tracker doubles the Radio Buddu FM talk show (28 Jan 2025);
 *     it is one placement here.
 *   - Capital FM appears three times on 1 Mar 2025 with 19%, 17% and 11%.
 *   - "SMART 24" and "SMART24" are written as one station, SMART24.
 *
 * Pure data + helpers — unit tested in tests/cleanCookingMediaReach.test.cjs.
 */

const MEDIA_SOURCE = 'BCCeC Master Tracker, December 2026';
const MEDIA_POPULATION = 48371300;
const CAMPAIGN_REACH = 0.4;
const MEDIUMS = ['TV', 'Radio', 'Billboard'];

// listenership is a fraction (0.44 = 44%); billboards carry 1 in the tracker.
const p = (date, district, medium, station, channel, listenership) => ({
  date, district, medium, station, channel, listenership,
});

const MEDIA_PLACEMENTS = [
  p('2024-11-02', 'Kampala', 'TV', 'SMART24', 'TV Show', 0.015),
  p('2024-11-22', 'Kampala', 'TV', 'SMART24', 'TV Show', 0.015),
  p('2024-12-05', 'Kaliro', 'Radio', 'NBS Radio', 'Radio Talk Show', 0.44),
  p('2025-01-23', 'Masaka', 'Radio', 'Centenary FM', 'Radio Adverts', 0.44),
  p('2025-01-28', 'Masaka', 'Radio', 'Radio Buddu FM', 'Radio Talk Show', 0.44),
  p('2025-01-29', 'Masaka', 'Radio', 'Radio Buddu FM', 'Radio Adverts', 0.44),
  p('2025-02-05', 'Mbale', 'Radio', 'Open Gate FM', 'Radio Adverts', 0.366),
  p('2025-02-05', 'Mbale', 'Radio', 'Elgon FM', 'Radio Adverts', 0.185),
  p('2025-02-11', 'Mbale', 'Radio', 'Open Gate FM', 'Radio Talk Show', 0.366),
  p('2025-02-11', 'Mbale', 'Radio', 'Elgon FM', 'Radio Talk Show', 0.185),
  p('2025-02-12', 'Jinja', 'Radio', 'NBS Radio', 'Radio Adverts', 0.44),
  p('2025-02-12', 'Jinja', 'Radio', 'Baba Radio', 'Radio Adverts', 0.15),
  p('2025-02-17', 'Jinja', 'Radio', 'NBS Radio', 'Radio Talk Show', 0.44),
  p('2025-02-19', 'Jinja', 'Radio', 'Baba Radio', 'Radio Talk Show', 0.15),
  p('2025-02-21', 'Ssembabule', 'Radio', 'Mbabule FM', 'Radio Adverts', 0.3),
  p('2025-03-01', 'Kampala', 'Radio', 'Capital FM', 'Radio Adverts', 0.19),
  p('2025-03-01', 'Kampala', 'Radio', 'Capital FM', 'Radio Adverts', 0.17),
  p('2025-03-01', 'Kampala', 'Radio', 'Capital FM', 'Radio Adverts', 0.11),
  p('2025-03-01', 'Kampala', 'Radio', 'Beat FM', 'Radio Adverts', 0.17),
  p('2025-03-01', 'Kampala', 'Radio', 'Beat FM', 'Radio Talk Show', 0.1),
  p('2025-03-02', 'Mbarara', 'Radio', 'Radio West FM', 'Radio Adverts', 0.306),
  p('2025-03-03', 'Mbarara', 'TV', 'TV West', 'TV Show', 0.1027),
  p('2025-03-04', 'Mbarara', 'Radio', 'Radio West FM', 'Radio Talk Show', 0.306),
  p('2025-03-12', 'Hoima', 'Radio', 'Liberty FM', 'Radio Talk Show', 0.144),
  p('2025-03-15', 'Nakasongola', 'Radio', 'Buruuli FM', 'Radio Talk Show', 0.3),
  p('2025-04-15', 'Gulu', 'Radio', 'Mega FM', 'Radio Talk Show', 0.32),
  p('2025-05-31', 'Kampala', 'Billboard', 'Mukwano billboard', 'Billboard', 1),
  p('2025-05-31', 'Mbarara', 'Billboard', 'Mbarara billboard', 'Billboard', 1),
  p('2025-05-31', 'Mukono', 'Billboard', 'Seeta billboard', 'Billboard', 1),
  p('2025-05-31', 'Wakiso', 'Billboard', 'Nkumba billboard', 'Billboard', 1),
  p('2025-05-31', 'Arua', 'Billboard', 'Arua billboard', 'Billboard', 1),
  p('2025-05-31', 'Kampala', 'Billboard', 'Lugogo billboard', 'Billboard', 1),
  p('2025-05-31', 'Mbale', 'Billboard', 'Mbale billboard', 'Billboard', 1),
  p('2025-05-31', 'Hoima', 'Billboard', 'Hoima billboard', 'Billboard', 1),
  p('2025-05-31', 'Jinja', 'Billboard', 'Jinja billboard', 'Billboard', 1),
  p('2025-05-31', 'Kampala', 'Radio', 'CBS', 'Radio Adverts', 0.036),
  p('2025-06-11', 'Mukono', 'Radio', 'Dunamis FM', 'Radio Adverts', 0.4),
  p('2025-06-11', 'Ssembabule', 'Radio', 'Mbabule FM', 'Radio Talk Show', 0.3),
  p('2025-06-16', 'Mukono', 'Radio', 'Dunamis FM', 'Radio Talk Show', 0.4),
  p('2025-06-19', 'Kampala', 'TV', 'NBS TV', 'TV Show', 0.44),
  p('2025-06-24', 'Nebbi', 'Radio', 'Rainbow FM', 'Radio Adverts', 0.4),
  p('2025-06-26', 'Nebbi', 'Radio', 'Rainbow FM', 'Radio Talk Show', 0.4),
  p('2025-06-26', 'Kampala', 'TV', 'NBS TV', 'TV Show', 0.44),
  p('2025-06-30', 'Kampala', 'Radio', 'CBS', 'Radio Adverts', 0.036),
  p('2025-07-11', 'Kampala', 'Radio', 'CBS', 'Radio Talk Show', 0.036),
  p('2025-07-31', 'Kampala', 'Radio', 'CBS', 'Radio Adverts', 0.036),
  p('2025-08-09', 'Kampala', 'Radio', 'Beat FM', 'Radio Talk Show', 0.17),
  p('2025-08-13', 'Kampala', 'Radio', 'Capital FM', 'Radio Talk Show', 0.19),
  p('2025-08-18', 'Kampala', 'TV', 'NTV Peoples Parliament', 'TV Show', 0.35),
  p('2025-08-21', 'Wakiso', 'TV', 'NTV Peoples Parliament', 'TV Show', 0.35),
  p('2025-08-31', 'Kampala', 'Billboard', 'Mukwano billboard', 'Billboard', 1),
  p('2025-08-31', 'Mukono', 'Billboard', 'Seeta billboard', 'Billboard', 1),
  p('2025-08-31', 'Wakiso', 'Billboard', 'Nkumba billboard', 'Billboard', 1),
  p('2025-08-31', 'Hoima', 'Billboard', 'Hoima billboard', 'Billboard', 1),
  p('2025-08-31', 'Mbarara', 'Billboard', 'Mbarara billboard', 'Billboard', 1),
  p('2025-08-31', 'Kampala', 'Billboard', 'Lugogo billboard', 'Billboard', 1),
  p('2025-08-31', 'Jinja', 'Billboard', 'Jinja billboard', 'Billboard', 1),
  p('2025-08-31', 'Arua', 'Billboard', 'Arua billboard', 'Billboard', 1),
  p('2025-09-10', 'Kampala', 'TV', 'Spark TV', 'TV Show', 0.2),
  p('2025-09-10', 'Kampala', 'TV', 'Dembe FM', 'Radio Adverts', 0.07),
  p('2025-09-11', 'Kampala', 'TV', 'NTV Peoples Parliament', 'TV Show', 0.35),
  p('2025-09-28', 'Kampala', 'TV', 'NTV Peoples Parliament', 'TV Show', 0.35),
  p('2025-10-21', 'Kampala', 'TV', 'NTV Peoples Parliament', 'TV Show', 0.35),
  p('2025-11-30', 'Mukono', 'Billboard', 'Seeta billboard', 'Billboard', 1),
  p('2025-11-30', 'Arua', 'Billboard', 'Arua billboard', 'Billboard', 1),
  p('2025-11-30', 'Kampala', 'Billboard', 'Lugogo billboard', 'Billboard', 1),
  p('2025-11-30', 'Jinja', 'Billboard', 'Jinja billboard', 'Billboard', 1),
  p('2025-11-30', 'Hoima', 'Billboard', 'Hoima billboard', 'Billboard', 1),
  p('2025-11-30', 'Mbarara', 'Billboard', 'Mbarara billboard', 'Billboard', 1),
  p('2025-11-30', 'Wakiso', 'Billboard', 'Nkumba billboard', 'Billboard', 1),
  p('2025-11-30', 'Kampala', 'Billboard', 'Mukwano billboard', 'Billboard', 1),
  p('2025-11-30', 'Mbale', 'Billboard', 'Mbale billboard', 'Billboard', 1),
];

function audiencePerAiring(placement) {
  if (placement.medium === 'Billboard') return null;
  return Math.round(MEDIA_POPULATION * placement.listenership * CAMPAIGN_REACH);
}

function summarizeMedia(placements = MEDIA_PLACEMENTS) {
  const byMedium = Object.fromEntries(MEDIUMS.map((m) => [m, 0]));
  const months = new Map();
  const stations = new Map();
  for (const pl of placements) {
    byMedium[pl.medium] = (byMedium[pl.medium] || 0) + 1;
    const month = pl.date.slice(0, 7);
    if (!months.has(month)) months.set(month, Object.fromEntries(MEDIUMS.map((m) => [m, 0])));
    months.get(month)[pl.medium] += 1;
    const s = stations.get(pl.station) || { station: pl.station, medium: pl.medium, placements: 0, listenershipMin: pl.listenership, listenershipMax: pl.listenership };
    s.placements += 1;
    s.listenershipMin = Math.min(s.listenershipMin, pl.listenership);
    s.listenershipMax = Math.max(s.listenershipMax, pl.listenership);
    stations.set(pl.station, s);
  }
  const dates = placements.map((pl) => pl.date).sort();
  const airTime = [...stations.values()]
    .filter((s) => s.medium !== 'Billboard')
    .map((s) => ({ ...s, audiencePerAiring: audiencePerAiring({ medium: s.medium, listenership: s.listenershipMax }) }))
    .sort((a, b) => b.audiencePerAiring - a.audiencePerAiring || a.station.localeCompare(b.station));
  return {
    placements: placements.length,
    byMedium,
    stations: stations.size,
    billboardSites: [...stations.values()].filter((s) => s.medium === 'Billboard').length,
    districts: new Set(placements.map((pl) => pl.district)).size,
    firstDate: dates[0] || null,
    lastDate: dates[dates.length - 1] || null,
    byMonth: [...months.entries()].sort().map(([month, counts]) => ({ month, ...counts })),
    airTime,
  };
}

module.exports = { MEDIA_SOURCE, MEDIA_POPULATION, CAMPAIGN_REACH, MEDIUMS, MEDIA_PLACEMENTS, audiencePerAiring, summarizeMedia };
