/**
 * BCCeC media placements (indirect reach), Phase 1: November 2024 –
 * November 2025. Source: BCCeC Master Tracker, "Cleaned Indirect Reach Data"
 * sheet (saved 10 December 2026, still named "Sheet1" in that file). All 72
 * rows match it exactly; its totals are 90,730,651 total reach and
 * 30,243,550 unique individual reach.
 *
 * Every placement uses Uganda's population, 48,371,300, as the standard:
 *   % listenership = the station's listeners as a share of UGANDA
 *                  = its coverage area x its local % / 48,371,300
 *                    (the tracker's "% Listenership" column Q; e.g.
 *                    Centenary FM 44% of Masaka's 1,457,300 = 1.33%)
 *   totalReach     = 48,371,300 x % listenership x 40% ("Total Reach")
 *   uniqueReach    = Total Reach / 3 ("Unique Individual Reach")
 * Never pair a station's LOCAL % with 48,371,300: that made Centenary FM
 * 8.5M per engagement instead of 256,485.
 *
 * A station's reach is the SUM of its engagements (CBS: 4 x 696,547).
 * Campaign reach is 40% for every channel. Media reach is never added to
 * people reached directly.
 *
 * Open points for M&E:
 *   - Dembe FM (10 Sep 2025) is filed under TV but is a radio advert.
 *   - "SMART 24" and "SMART24" are written as one station, SMART24.
 *
 * Pure data + helpers — unit tested in tests/cleanCookingMediaReach.test.cjs.
 */

const MEDIA_SOURCE = 'BCCeC Master Tracker, Cleaned Indirect Reach Data, December 2026';
const MEDIA_POPULATION = 48371300;
const CAMPAIGN_REACH = 0.4;
const MEDIUMS = ['TV', 'Radio', 'Billboard'];

// listenership: share of Uganda as a fraction (0.0133 = 1.33%).
const p = (date, district, medium, station, channel, listenership, totalReach, uniqueReach) => ({
  date, district, medium, station, channel, listenership, totalReach, uniqueReach,
});

const MEDIA_PLACEMENTS = [
  p('2024-11-02', 'Kampala', 'TV', 'SMART24', 'TV Show', 0.015, 290228, 96743),
  p('2024-11-22', 'Kampala', 'TV', 'SMART24', 'TV Show', 0.015, 290228, 96743),
  p('2024-12-05', 'Kaliro', 'Radio', 'NBS Radio', 'Radio Talk Show', 0.04271, 826373, 275458),
  p('2025-01-23', 'Masaka', 'Radio', 'Centenary FM', 'Radio Adverts', 0.013256, 256485, 85495),
  p('2025-01-28', 'Masaka', 'Radio', 'Radio Buddu FM', 'Radio Talk Show', 0.040364, 780982, 260327),
  p('2025-01-29', 'Masaka', 'Radio', 'Radio Buddu FM', 'Radio Adverts', 0.040364, 780982, 260327),
  p('2025-02-05', 'Mbale', 'Radio', 'Open Gate FM', 'Radio Adverts', 0.012084, 233815, 77938),
  p('2025-02-05', 'Mbale', 'Radio', 'Elgon FM', 'Radio Adverts', 0.006108, 118185, 39395),
  p('2025-02-11', 'Mbale', 'Radio', 'Open Gate FM', 'Radio Talk Show', 0.012084, 233815, 77938),
  p('2025-02-11', 'Mbale', 'Radio', 'Elgon FM', 'Radio Talk Show', 0.006108, 118185, 39395),
  p('2025-02-12', 'Jinja', 'Radio', 'NBS Radio', 'Radio Adverts', 0.04271, 826373, 275458),
  p('2025-02-12', 'Jinja', 'Radio', 'Baba Radio', 'Radio Adverts', 0.01456, 281718, 93906),
  p('2025-02-17', 'Jinja', 'Radio', 'NBS Radio', 'Radio Talk Show', 0.04271, 826373, 275458),
  p('2025-02-19', 'Jinja', 'Radio', 'Baba Radio', 'Radio Talk Show', 0.01456, 281718, 93906),
  p('2025-02-21', 'Ssembabule', 'Radio', 'Mbabule FM', 'Radio Adverts', 0.009679, 187272, 62424),
  p('2025-03-01', 'Kampala', 'Radio', 'Capital FM', 'Radio Adverts', 0.018443, 356843, 118948),
  p('2025-03-01', 'Kampala', 'Radio', 'Capital FM', 'Radio Adverts', 0.015595, 301743, 100581),
  p('2025-03-01', 'Kampala', 'Radio', 'Capital FM', 'Radio Adverts', 0.008477, 164014, 54671),
  p('2025-03-01', 'Kampala', 'Radio', 'Beat FM', 'Radio Adverts', 0.015595, 301743, 100581),
  p('2025-03-01', 'Kampala', 'Radio', 'Beat FM', 'Radio Talk Show', 0.007706, 149104, 49701),
  p('2025-03-02', 'Mbarara', 'Radio', 'Radio West FM', 'Radio Adverts', 0.023581, 456258, 152086),
  p('2025-03-03', 'Mbarara', 'TV', 'TV West', 'TV Show', 0.1027, 1987093, 662364),
  p('2025-03-04', 'Mbarara', 'Radio', 'Radio West FM', 'Radio Talk Show', 0.023581, 456258, 152086),
  p('2025-03-12', 'Hoima', 'Radio', 'Liberty FM', 'Radio Talk Show', 0.008229, 159212, 53071),
  p('2025-03-15', 'Nakasongola', 'Radio', 'Buruuli FM', 'Radio Talk Show', 0.014384, 278304, 92768),
  p('2025-04-15', 'Gulu', 'Radio', 'Mega FM', 'Radio Talk Show', 0.013845, 267878, 89293),
  p('2025-05-31', 'Kampala', 'Billboard', 'Mukwano billboard', 'Billboard', 0.044054, 852377, 284126),
  p('2025-05-31', 'Mbarara', 'Billboard', 'Mbarara billboard', 'Billboard', 0.026918, 520819, 173606),
  p('2025-05-31', 'Mukono', 'Billboard', 'Seeta billboard', 'Billboard', 0.036986, 715630, 238543),
  p('2025-05-31', 'Wakiso', 'Billboard', 'Nkumba billboard', 'Billboard', 0.026074, 504495, 168165),
  p('2025-05-31', 'Arua', 'Billboard', 'Arua billboard', 'Billboard', 0.024997, 483655, 161218),
  p('2025-05-31', 'Kampala', 'Billboard', 'Lugogo billboard', 'Billboard', 0.041202, 797194, 265731),
  p('2025-05-31', 'Mbale', 'Billboard', 'Mbale billboard', 'Billboard', 0.02462, 476352, 158784),
  p('2025-05-31', 'Hoima', 'Billboard', 'Hoima billboard', 'Billboard', 0.024718, 478255, 159418),
  p('2025-05-31', 'Jinja', 'Billboard', 'Jinja billboard', 'Billboard', 0.040646, 786436, 262145),
  p('2025-05-31', 'Kampala', 'Radio', 'CBS', 'Radio Adverts', 0.036, 696547, 232182),
  p('2025-06-11', 'Mukono', 'Radio', 'Dunamis FM', 'Radio Adverts', 0.064372, 1245504, 415168),
  p('2025-06-11', 'Ssembabule', 'Radio', 'Mbabule FM', 'Radio Talk Show', 0.009679, 187272, 62424),
  p('2025-06-16', 'Mukono', 'Radio', 'Dunamis FM', 'Radio Talk Show', 0.064372, 1245504, 415168),
  p('2025-06-19', 'Kampala', 'TV', 'NBS TV', 'TV Show', 0.44, 8513349, 2837783),
  p('2025-06-24', 'Nebbi', 'Radio', 'Rainbow FM', 'Radio Adverts', 0.020687, 400256, 133419),
  p('2025-06-26', 'Nebbi', 'Radio', 'Rainbow FM', 'Radio Talk Show', 0.020687, 400256, 133419),
  p('2025-06-26', 'Kampala', 'TV', 'NBS TV', 'TV Show', 0.44, 8513349, 2837783),
  p('2025-06-30', 'Kampala', 'Radio', 'CBS', 'Radio Adverts', 0.036, 696547, 232182),
  p('2025-07-11', 'Kampala', 'Radio', 'CBS', 'Radio Talk Show', 0.036, 696547, 232182),
  p('2025-07-31', 'Kampala', 'Radio', 'CBS', 'Radio Adverts', 0.036, 696547, 232182),
  p('2025-08-09', 'Kampala', 'Radio', 'Beat FM', 'Radio Talk Show', 0.015595, 301743, 100581),
  p('2025-08-13', 'Kampala', 'Radio', 'Capital FM', 'Radio Talk Show', 0.018443, 356843, 118948),
  p('2025-08-18', 'Kampala', 'TV', 'NTV Peoples Parliament', 'TV Show', 0.35, 6771982, 2257327),
  p('2025-08-21', 'Wakiso', 'TV', 'NTV Peoples Parliament', 'TV Show', 0.35, 6771982, 2257327),
  p('2025-08-31', 'Kampala', 'Billboard', 'Mukwano billboard', 'Billboard', 0.063424, 1227154, 409051),
  p('2025-08-31', 'Mukono', 'Billboard', 'Seeta billboard', 'Billboard', 0.063424, 1227154, 409051),
  p('2025-08-31', 'Wakiso', 'Billboard', 'Nkumba billboard', 'Billboard', 0.023205, 448990, 149663),
  p('2025-08-31', 'Hoima', 'Billboard', 'Hoima billboard', 'Billboard', 0.016358, 316510, 105503),
  p('2025-08-31', 'Mbarara', 'Billboard', 'Mbarara billboard', 'Billboard', 0.036898, 713920, 237973),
  p('2025-08-31', 'Kampala', 'Billboard', 'Lugogo billboard', 'Billboard', 0.05151, 996640, 332213),
  p('2025-08-31', 'Jinja', 'Billboard', 'Jinja billboard', 'Billboard', 0.028046, 542640, 180880),
  p('2025-08-31', 'Arua', 'Billboard', 'Arua billboard', 'Billboard', 0.017515, 338880, 112960),
  p('2025-09-10', 'Kampala', 'TV', 'Spark TV', 'TV Show', 0.2, 3869704, 1289901),
  p('2025-09-10', 'Kampala', 'TV', 'Dembe FM', 'Radio Adverts', 0.006422, 124247, 41416),
  p('2025-09-11', 'Kampala', 'TV', 'NTV Peoples Parliament', 'TV Show', 0.35, 6771982, 2257327),
  p('2025-09-28', 'Kampala', 'TV', 'NTV Peoples Parliament', 'TV Show', 0.35, 6771982, 2257327),
  p('2025-10-21', 'Kampala', 'TV', 'NTV Peoples Parliament', 'TV Show', 0.35, 6771982, 2257327),
  p('2025-11-30', 'Mukono', 'Billboard', 'Seeta billboard', 'Billboard', 0.063424, 1227154, 409051),
  p('2025-11-30', 'Arua', 'Billboard', 'Arua billboard', 'Billboard', 0.017515, 338880, 112960),
  p('2025-11-30', 'Kampala', 'Billboard', 'Lugogo billboard', 'Billboard', 0.05151, 996640, 332213),
  p('2025-11-30', 'Jinja', 'Billboard', 'Jinja billboard', 'Billboard', 0.028046, 542640, 180880),
  p('2025-11-30', 'Hoima', 'Billboard', 'Hoima billboard', 'Billboard', 0.016358, 316510, 105503),
  p('2025-11-30', 'Mbarara', 'Billboard', 'Mbarara billboard', 'Billboard', 0.036898, 713920, 237973),
  p('2025-11-30', 'Wakiso', 'Billboard', 'Nkumba billboard', 'Billboard', 0.023205, 448990, 149663),
  p('2025-11-30', 'Kampala', 'Billboard', 'Mukwano billboard', 'Billboard', 0.063424, 1227154, 409051),
  p('2025-11-30', 'Mbale', 'Billboard', 'Mbale billboard', 'Billboard', 0.02462, 476352, 158784),
];

function summarizeMedia(placements = MEDIA_PLACEMENTS) {
  const byMedium = Object.fromEntries(MEDIUMS.map((m) => [m, 0]));
  const reachByMedium = Object.fromEntries(MEDIUMS.map((m) => [m, 0]));
  const months = new Map();
  const stations = new Map();
  for (const pl of placements) {
    byMedium[pl.medium] = (byMedium[pl.medium] || 0) + 1;
    reachByMedium[pl.medium] = (reachByMedium[pl.medium] || 0) + pl.totalReach;
    const month = pl.date.slice(0, 7);
    if (!months.has(month)) months.set(month, Object.fromEntries(MEDIUMS.map((m) => [m, 0])));
    months.get(month)[pl.medium] += 1;
    const s = stations.get(pl.station) || { station: pl.station, medium: pl.medium, placements: 0, totalReach: 0, uniqueReach: 0, listenership: pl.listenership, perAiring: new Set() };
    s.placements += 1;
    s.totalReach += pl.totalReach;
    s.uniqueReach += pl.uniqueReach;
    s.perAiring.add(pl.totalReach);
    stations.set(pl.station, s);
  }
  const list = [...stations.values()]
    .map(({ perAiring, ...s }) => ({ ...s, perAiring: [...perAiring].sort((a, b) => b - a) }))
    .sort((a, b) => b.totalReach - a.totalReach || a.station.localeCompare(b.station));
  const dates = placements.map((pl) => pl.date).sort();
  return {
    placements: placements.length,
    byMedium,
    reachByMedium,
    totalReach: placements.reduce((n, pl) => n + pl.totalReach, 0),
    uniqueReach: placements.reduce((n, pl) => n + pl.uniqueReach, 0),
    stations: stations.size,
    billboardSites: list.filter((s) => s.medium === 'Billboard').length,
    districts: new Set(placements.map((pl) => pl.district)).size,
    firstDate: dates[0] || null,
    lastDate: dates[dates.length - 1] || null,
    byMonth: [...months.entries()].sort().map(([month, counts]) => ({ month, ...counts })),
    airTime: list.filter((s) => s.medium !== 'Billboard'),
    billboards: list.filter((s) => s.medium === 'Billboard'),
  };
}

module.exports = { MEDIA_SOURCE, MEDIA_POPULATION, CAMPAIGN_REACH, MEDIUMS, MEDIA_PLACEMENTS, summarizeMedia };
