/**
 * Participant-log events under the logframe activity they delivered.
 * Pure; tested in tests/logframeEvents.test.cjs.
 *
 * An event names its logframe activity by code (logframeCode), or, for
 * older entries, by the project activity set up from it (activityId).
 */
const { participantLabel } = require('../cleanCooking/participantDomain');

function eventTitle(e) {
  if (e.eventName) return e.eventName;
  const type = e.engagementType === 'other' && e.engagementOther ? e.engagementOther : participantLabel('engagementType', e.engagementType);
  return [type, e.venue || e.district].filter(Boolean).join(', ');
}

function eventsByItem({ items = [], events = [] }) {
  const byCode = new Map();
  const byActivity = new Map();
  for (const item of items) {
    if (item.level !== 'activity') continue;
    byCode.set(item.code, item.$id);
    if (item.activityId) byActivity.set(item.activityId, item.$id);
  }
  const out = {};
  for (const e of events) {
    const itemId = (e.logframeCode && byCode.get(e.logframeCode)) || (e.activityId && byActivity.get(e.activityId));
    if (!itemId) continue;
    (out[itemId] ||= []).push({
      $id: e.$id,
      title: eventTitle(e),
      date: e.activityDate,
      district: e.district || '',
      people: Number(e.total) || 0,
      partner: e.source === 'third_party',
    });
  }
  for (const list of Object.values(out)) list.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  return out;
}

module.exports = { eventsByItem, eventTitle };
