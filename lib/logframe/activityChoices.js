/**
 * Logframe activities grouped the way people find them: outcome, then output,
 * then activity (e.g. 2.4 → 2.4.1 → 2.4.1.1). Used to link events to the
 * activity they delivered. Pure; tested in tests/logframeActivityChoices.test.cjs.
 */

const { LEVEL_LABELS, compareCodes } = require('./logframeDomain');

const labelOf = (item) => item.levelLabel || LEVEL_LABELS[item.level] || item.level;

/**
 * items → [{ code, title, label, outputs: [{ code, title, label, activities: [{ code, title }] }] }]
 * An activity with no output above it sits under an output entry with code ''
 * ("Directly under the outcome"); one with no outcome either, under an outcome with code ''.
 */
function activityChoices(items = []) {
  const byCode = new Map(items.map((i) => [i.code, i]));
  const above = (item, level) => {
    const seen = new Set();
    for (let p = byCode.get(item.parentCode); p && !seen.has(p.code); p = byCode.get(p.parentCode)) {
      if (p.level === level) return p;
      seen.add(p.code);
    }
    return null;
  };
  const outcomes = new Map();
  const activities = items.filter((i) => i.level === 'activity').sort((a, b) => compareCodes(a.code, b.code));
  for (const activity of activities) {
    const outcome = above(activity, 'outcome');
    const output = above(activity, 'output');
    const oKey = outcome?.code || '';
    if (!outcomes.has(oKey)) {
      outcomes.set(oKey, { code: oKey, title: outcome?.title || 'Other activities', label: outcome ? labelOf(outcome) : '', outputs: new Map() });
    }
    const group = outcomes.get(oKey);
    const pKey = output?.code || '';
    if (!group.outputs.has(pKey)) {
      group.outputs.set(pKey, { code: pKey, title: output?.title || 'Directly under the outcome', label: output ? labelOf(output) : '', activities: [] });
    }
    group.outputs.get(pKey).activities.push({ code: activity.code, title: activity.title });
  }
  const sortByCode = (a, b) => (a.code === '' ? 1 : b.code === '' ? -1 : compareCodes(a.code, b.code));
  return [...outcomes.values()].sort(sortByCode).map((o) => ({ ...o, outputs: [...o.outputs.values()].sort(sortByCode) }));
}

/** Where a chosen activity code sits: { outcome, output } codes ('' when none). */
function placeOf(choices, activityCode) {
  for (const o of choices) {
    for (const p of o.outputs) {
      if (p.activities.some((a) => a.code === activityCode)) return { outcome: o.code, output: p.code };
    }
  }
  return null;
}

module.exports = { activityChoices, placeOf };
