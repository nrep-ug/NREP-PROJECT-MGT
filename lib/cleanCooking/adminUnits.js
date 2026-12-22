/**
 * Uganda's administrative units (region → district → county → sub-county),
 * from lib/cleanCooking/ugandaAdminUnits.json (OCHA / UBOS 2020, rebuilt by
 * scripts/build-uganda-admin-units.js).
 *
 * Codes nest: a sub-county code (UGA.001.001.001.001) starts with its
 * county, district and region codes, so one code places an event fully.
 *
 * Pure functions, unit tested in tests/cleanCookingAdminUnits.test.cjs.
 */
const UNITS = require('./ugandaAdminUnits.json');

const REGIONS = UNITS.regions;
const byCode = (list) => new Map(list.map((u) => [u.code, u]));
const REGION = byCode(UNITS.regions);
const DISTRICT = byCode(UNITS.districts);
const COUNTY = byCode(UNITS.counties);
const SUBCOUNTY = byCode(UNITS.subcounties);
const DISTRICT_BY_NAME = new Map(UNITS.districts.map((d) => [d.name.toLowerCase(), d]));

const districtsIn = (regionCode) => UNITS.districts.filter((d) => d.region === regionCode);
const countiesIn = (districtCode) => UNITS.counties.filter((c) => c.district === districtCode);
const subcountiesIn = (countyCode) => UNITS.subcounties.filter((s) => s.county === countyCode);
const districtByName = (name) => DISTRICT_BY_NAME.get(String(name || '').trim().toLowerCase()) || null;

/** Everything about a sub-county code, or null when it is not on the official list. */
function placeOf(subcountyCode) {
  const sub = SUBCOUNTY.get(subcountyCode);
  if (!sub) return null;
  const county = COUNTY.get(sub.county);
  const district = DISTRICT.get(county.district);
  const region = REGION.get(district.region);
  return {
    regionCode: region.code, region: region.name,
    districtCode: district.code, district: district.name,
    countyCode: county.code, county: county.name,
    subcountyCode: sub.code, subcounty: sub.name,
    lat: sub.lat, lon: sub.lon,
  };
}

module.exports = { ADMIN_UNITS_SOURCE: UNITS.source, REGIONS, countiesIn, districtByName, districtsIn, placeOf, subcountiesIn };
