/**
 * What the public map shows. Only events quality assurance has published and that sit in
 * an official sub-county; each keeps its type, month, place and people
 * reached (total, women, men) — never names, venues, notes, refugee,
 * disability or age figures, or who entered it.
 *
 * Pure functions, unit tested in tests/cleanCookingPublicMap.test.cjs.
 */
const { placeOf } = require('./adminUnits');
const { PARTICIPANT_OPTIONS } = require('./participantDomain');

const TYPE_LABEL = Object.fromEntries(PARTICIPANT_OPTIONS.engagementType.map((o) => [o.value, o.label]));

/** The public view of one event, or null when it must not be shown. */
function publicEvent(event) {
  if (!event?.publicMap) return null;
  const place = placeOf(event.subcountyCode);
  if (!place) return null;
  const sexKnown = !(event.notRecorded || []).includes('sex');
  return {
    id: event.$id,
    type: event.engagementType,
    // "Other" stays generic: its typed name is free text.
    typeLabel: TYPE_LABEL[event.engagementType] || 'Other',
    month: String(event.activityDate || '').slice(0, 7),
    region: place.region,
    district: place.district,
    county: place.county,
    subcounty: place.subcounty,
    subcountyCode: place.subcountyCode,
    lat: place.lat,
    lon: place.lon,
    people: event.total || 0,
    female: sexKnown ? event.female ?? null : null,
    male: sexKnown ? event.male ?? null : null,
  };
}

/** Published events as one pin per sub-county, plus totals and the years present. */
function publicMapData(events = []) {
  const shown = events.map(publicEvent).filter(Boolean).sort((a, b) => b.month.localeCompare(a.month));
  const pins = new Map();
  for (const e of shown) {
    const pin = pins.get(e.subcountyCode) || { subcountyCode: e.subcountyCode, subcounty: e.subcounty, county: e.county, district: e.district, region: e.region, lat: e.lat, lon: e.lon, people: 0, events: [] };
    pin.people += e.people;
    pin.events.push(e);
    pins.set(e.subcountyCode, pin);
  }
  return {
    pins: [...pins.values()].sort((a, b) => b.people - a.people),
    totals: {
      events: shown.length,
      people: shown.reduce((s, e) => s + e.people, 0),
      subcounties: pins.size,
      districts: new Set(shown.map((e) => e.district)).size,
    },
    years: [...new Set(shown.map((e) => e.month.slice(0, 4)))].sort().reverse(),
    types: PARTICIPANT_OPTIONS.engagementType.filter((o) => shown.some((e) => e.type === o.value)).map((o) => ({ value: o.value, label: o.label })),
  };
}

module.exports = { publicEvent, publicMapData };
