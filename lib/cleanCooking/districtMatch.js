/**
 * Match district names typed in the participant log to the official district
 * shapes (lib/cleanCooking/ugandaDistricts.json, 135 districts, 2020).
 * Pure and CJS so it can be unit tested (tests/cleanCookingDistrictMatch.test.cjs).
 */

const norm = (s) => String(s || '').toLowerCase().replace(/\b(city|municipality|district)\b/g, '').replace(/[^a-z]/g, '');

// Spellings and cities that sit inside a 2020 district.
const ALIASES = {
  fortportal: 'Kabarole',
  nakasogola: 'Nakasongola',
  luweero: 'Luwero',
  sembabule: 'Ssembabule',
};

/** name → official district name, or null when it can't be placed. */
function makeDistrictMatcher(officialNames) {
  const byKey = new Map(officialNames.map((n) => [norm(n), n]));
  return (name) => {
    const key = norm(name);
    if (!key) return null;
    if (byKey.has(key)) return byKey.get(key);
    const alias = ALIASES[key];
    return alias && byKey.has(norm(alias)) ? byKey.get(norm(alias)) : null;
  };
}

/**
 * Sum log rows ({ district, people, events }) onto official districts.
 * Returns { reached: Map(official → { people, events, names }), unplaced: [rows] }.
 */
function placeOnDistricts(rows, officialNames) {
  const match = makeDistrictMatcher(officialNames);
  const reached = new Map();
  const unplaced = [];
  for (const row of rows) {
    const official = match(row.district);
    if (!official) { unplaced.push(row); continue; }
    const cur = reached.get(official) || { people: 0, events: 0, names: [] };
    cur.people += row.people || 0;
    cur.events += row.events || 0;
    if (!cur.names.includes(row.district)) cur.names.push(row.district);
    reached.set(official, cur);
  }
  return { reached, unplaced };
}

module.exports = { makeDistrictMatcher, placeOnDistricts };
