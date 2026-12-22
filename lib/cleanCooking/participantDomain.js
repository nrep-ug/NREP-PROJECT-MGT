/**
 * Participant log: one record per engagement event (counts only, no names).
 * Pure functions, unit tested in tests/cleanCookingParticipantDomain.test.cjs.
 *
 * Every breakdown (sex, age, nationality, disability) must add up to the
 * event total, unless that breakdown is marked "not recorded". Imported rows
 * that don't add up keep their reported numbers, but the breakdown is marked
 * not recorded and the record is flagged for review, so dashboards never use
 * numbers that contradict the total.
 *
 * Options are DRAFT until M&E approves; adding values later is safe,
 * renaming stored values is not.
 */

const { cleanText } = require('./domain');
const { placeOf } = require('./adminUnits');
const { HUB_OPTIONS } = require('./hubDomain');

const opt = (value, label, icon) => ({ value, label, icon });

const PARTICIPANT_OPTIONS = {
  source: [
    opt('nrep', 'NREP activity', 'bi-megaphone'),
    opt('third_party', 'Partner / third-party event', 'bi-people'),
  ],
  engagementType: [
    opt('awareness_outreach', 'Behaviour change awareness outreach', 'bi-megaphone'),
    opt('champions_training', 'Clean cooking champions training', 'bi-mortarboard'),
    opt('exhibition_demo', 'Exhibition / cooking demonstration', 'bi-fire'),
    opt('workshop_meeting', 'Workshop / meeting / conference', 'bi-easel'),
    opt('media', 'Media (radio, TV, press)', 'bi-broadcast'),
    opt('survey', 'Survey / study', 'bi-clipboard-data'),
    opt('other', 'Other', 'bi-three-dots'),
  ],
  // Same values as hubs, so one data owner covers both.
  context: HUB_OPTIONS.context,
  // Who the event mainly reached.
  audience: [
    opt('academia', 'Academia (schools, colleges, universities)', 'bi-mortarboard'),
    opt('religious', 'Religious (churches, mosques, faith groups)', 'bi-house-heart'),
    opt('cultural', 'Cultural (cultural institutions and leaders)', 'bi-bank'),
    opt('general_public', 'General public', 'bi-people'),
  ],
  group: [
    opt('sex', 'Sex'),
    opt('age', 'Age'),
    opt('nationality', 'Nationality'),
    opt('disability', 'Disability'),
  ],
  reviewStatus: [
    opt('ok', 'Checked'),
    opt('needs_review', 'Needs review'),
  ],
};

const participantValues = (key) => PARTICIPANT_OPTIONS[key].map((o) => o.value);
const participantLabel = (key, value) => PARTICIPANT_OPTIONS[key]?.find((o) => o.value === value)?.label || value || '—';

const COUNT_KEYS = [
  'total', 'male', 'female', 'age18to24', 'age25to35', 'age36plus',
  'ugandan', 'refugee', 'foreigner', 'maleRefugee', 'femaleRefugee', 'disabilityYes',
];
const GROUP_PARTS = {
  sex: ['male', 'female'],
  age: ['age18to24', 'age25to35', 'age36plus'],
  nationality: ['ugandan', 'refugee', 'foreigner'],
};

class ParticipantValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ParticipantValidationError';
  }
}

const isBlank = (v) => v === undefined || v === null || v === '';

/** Whole number ≥ 0, or null when blank. Throws on anything else. */
function count(value, label) {
  if (isBlank(value)) return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > 10000000) throw new ParticipantValidationError(`${label} must be a whole number of 0 or more.`);
  return n;
}

function isoDate(value) {
  const s = String(value || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(`${s}T00:00:00Z`))) return null;
  return s;
}

const sumOf = (record, keys) => keys.reduce((n, k) => n + (record[k] || 0), 0);

/**
 * Problems with the numbers, as plain sentences. A group marked not recorded
 * is skipped (except that it may never exceed the total).
 */
function countIssues(r) {
  const issues = [];
  const off = (group, label, sum) => {
    if (sum !== r.total) issues.push({ group, message: `${label} add up to ${sum}, not ${r.total}.` });
  };
  const skip = (group) => (r.notRecorded || []).includes(group);
  if (!skip('sex')) off('sex', 'Male + female', sumOf(r, GROUP_PARTS.sex));
  if (!skip('age')) off('age', 'Age groups', sumOf(r, GROUP_PARTS.age));
  if (!skip('nationality')) off('nationality', 'Ugandans + refugees + foreigners', sumOf(r, GROUP_PARTS.nationality));
  if (!skip('disability') && (r.disabilityYes || 0) > r.total) {
    issues.push({ group: 'disability', message: `People with a disability (${r.disabilityYes}) can't be more than the total (${r.total}).` });
  }
  const hasRefugeeSplit = r.maleRefugee !== null || r.femaleRefugee !== null;
  if (hasRefugeeSplit && !skip('nationality') && (r.maleRefugee || 0) + (r.femaleRefugee || 0) !== (r.refugee || 0)) {
    issues.push({ group: 'nationality', message: `Refugee men + women add up to ${(r.maleRefugee || 0) + (r.femaleRefugee || 0)}, not ${r.refugee || 0}.` });
  }
  return issues;
}

/**
 * Validate and normalise one event.
 * strict (default): any count problem is an error (the form).
 * strict false: count problems are returned in `issues` (imports).
 * requireActivity: the event must name the activity it delivered (a logframe code or a project activity)
 * (events entered in the app; imported history may have none).
 * requirePlace: the event must name its sub-county (official list) or, when
 * the place is not on the list, a typed place (new events entered in the app).
 */
function validateParticipantEvent(body = {}, { strict = true, requireActivity = false, requirePlace = false } = {}) {
  const fail = (m) => { throw new ParticipantValidationError(m); };

  const source = participantValues('source').includes(body.source) ? body.source : fail('Choose whether NREP ran the event or a partner did.');
  const engagementType = participantValues('engagementType').includes(body.engagementType) ? body.engagementType : fail('Choose the type of engagement.');
  const engagementOther = cleanText(body.engagementOther, 120);
  if (engagementType === 'other' && !engagementOther) fail('Name the type of engagement.');
  const eventName = cleanText(body.eventName, 200);
  if (source === 'third_party' && !eventName) fail('Give the name of the partner event.');
  // Exhibitions (e.g. a week-long expo) are NREP's own; the people count is an estimate.
  const isExhibition = Boolean(body.isExhibition);
  if (isExhibition && source !== 'nrep') fail('Exhibitions are logged as NREP activities only.');
  const days = isExhibition ? count(body.exhibitionDays, 'Days of the exhibition') : null;
  if (isExhibition && strict && !days) fail('Give the number of days of the exhibition.');
  if (days !== null && (days < EXHIBITION_MIN_DAYS || days > EXHIBITION_MAX_DAYS)) fail(`Days of the exhibition must be from ${EXHIBITION_MIN_DAYS} to ${EXHIBITION_MAX_DAYS}.`);
  const activityDate = isoDate(body.activityDate) || fail('Give the date the activity was held.');
  // Optional event span (e.g. a 3-day expo). The activity date is the day
  // it was held and must fall inside the span; people are counted once.
  let startDate = null;
  let endDate = null;
  if (!isBlank(body.startDate) || !isBlank(body.endDate)) {
    startDate = isBlank(body.startDate) ? activityDate : (isoDate(body.startDate) || fail('The start date is not a valid date.'));
    endDate = isBlank(body.endDate) ? activityDate : (isoDate(body.endDate) || fail('The end date is not a valid date.'));
    if (endDate < startDate) fail('The end date can’t be before the start date.');
    if (activityDate < startDate || activityDate > endDate) fail('The activity date must fall between the start and end dates.');
    if (startDate === activityDate && endDate === activityDate) { startDate = null; endDate = null; }
  }
  const activityId = cleanText(body.activityId, 64) || null;
  // The logframe activity it delivered, by code (e.g. "2.4.1.1").
  const logframeCode = cleanText(body.logframeCode, 40) || null;
  if (logframeCode && !/^[A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*$/.test(logframeCode)) fail('That logframe code is not valid (use the form 2.4.1.1).');
  if (requireActivity && !activityId && !logframeCode) fail('Choose the activity this event was part of.');
  // Place: an official sub-county fixes the district (lib/cleanCooking/adminUnits.js).
  const subcountyCode = cleanText(body.subcountyCode, 32) || null;
  const place = subcountyCode ? (placeOf(subcountyCode) || fail('Choose the sub-county from the list.')) : null;
  const placeOther = place ? null : cleanText(body.placeOther, 120) || null;
  if (requirePlace && !place && !placeOther) fail('Choose the sub-county, or choose “Not on the list” and type the place.');
  const district = place ? place.district : cleanText(body.district, 100) || fail('Choose the district.');
  const context = participantValues('context').includes(body.context) ? body.context : 'development';
  const audience = isBlank(body.audience) ? null : participantValues('audience').includes(body.audience) ? body.audience : fail('Choose the category from the list.');

  const record = {
    source, engagementType, engagementOther: engagementType === 'other' ? engagementOther : null,
    eventName: eventName || null,
    description: cleanText(body.description, 1000) || null,
    activityDate, startDate, endDate, activityId, logframeCode, district, subcountyCode, placeOther,
    venue: cleanText(body.venue, 160) || null,
    context,
    audience,
    responsiblePerson: cleanText(body.responsiblePerson, 120) || null,
    ageSplitEstimated: Boolean(body.ageSplitEstimated),
    isExhibition,
    exhibitionDays: days || null,
    notRecorded: [...new Set((Array.isArray(body.notRecorded) ? body.notRecorded : []).filter((g) => participantValues('group').includes(g)))],
  };
  const labels = {
    total: 'Total participants', male: 'Male', female: 'Female', age18to24: 'Age 18–24', age25to35: 'Age 25–35', age36plus: 'Age 36+',
    ugandan: 'Ugandans', refugee: 'Refugees', foreigner: 'Foreigners', maleRefugee: 'Refugee men', femaleRefugee: 'Refugee women', disabilityYes: 'People with a disability',
  };
  for (const key of COUNT_KEYS) record[key] = count(body[key], labels[key]);
  if (!record.total) fail('Give the total number of participants.');
  for (const key of COUNT_KEYS) if (key !== 'maleRefugee' && key !== 'femaleRefugee' && record[key] === null) record[key] = 0;

  const issues = countIssues(record);
  if (strict && issues.length) fail(issues[0].message);
  return { record, issues };
}

/**
 * Split "below 35" into 18–24 and 25–35 the way the cleaned log did
 * (38% / 62%), in whole people. The result is flagged as an estimate.
 */
function splitBelow35(below35, share1824 = 0.38) {
  const a = Math.round(below35 * share1824);
  return { age18to24: a, age25to35: below35 - a };
}

/** Round fractional parts to whole people while keeping their sum. */
function roundKeepingSum(values) {
  const target = Math.round(values.reduce((n, v) => n + v, 0));
  const floors = values.map(Math.floor);
  let left = target - floors.reduce((n, v) => n + v, 0);
  const order = values.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) { if (left <= 0) break; floors[i] += 1; left -= 1; }
  return floors;
}

/**
 * Exhibitions: people reached = participants counted × 0.8 × days of the
 * exhibition (as entered; otherwise first to last day, both included; else 1).
 */
const EXHIBITION_FACTOR = 0.8;
const EXHIBITION_MIN_DAYS = 2;
const EXHIBITION_MAX_DAYS = 9;
const DAY_MS = 86400000;

function exhibitionDays(e) {
  if (Number.isInteger(e.exhibitionDays) && e.exhibitionDays > 0) return e.exhibitionDays;
  if (!e.startDate || !e.endDate) return 1;
  const days = Math.round((Date.parse(`${e.endDate}T00:00:00Z`) - Date.parse(`${e.startDate}T00:00:00Z`)) / DAY_MS) + 1;
  return Number.isFinite(days) && days > 0 ? days : 1;
}

/** People reached by one event: the count, or the exhibition estimate. */
function peopleReached(e) {
  const t = e.total || 0;
  return e.isExhibition ? Math.round(t * EXHIBITION_FACTOR * exhibitionDays(e)) : t;
}

/**
 * An exhibition with every count scaled by the same factor, so its breakdowns
 * still add up to the estimate. Other events are returned unchanged.
 */
function scaleForReach(e) {
  if (!e.isExhibition) return e;
  const f = EXHIBITION_FACTOR * exhibitionDays(e);
  const out = { ...e, total: peopleReached(e) };
  for (const parts of [...Object.values(GROUP_PARTS), ['maleRefugee', 'femaleRefugee']]) {
    const scaled = roundKeepingSum(parts.map((k) => (e[k] || 0) * f));
    parts.forEach((k, i) => { if (e[k] !== null && e[k] !== undefined) out[k] = scaled[i]; });
  }
  out.disabilityYes = Math.min(out.total, Math.round((e.disabilityYes || 0) * f));
  return out;
}

const monthOf = (date) => String(date || '').slice(0, 7);

/** Event-size bands for the dashboard histogram (upper bound inclusive). */
const SIZE_BANDS = [
  { label: '1–50', max: 50 },
  { label: '51–100', max: 100 },
  { label: '101–250', max: 250 },
  { label: '251–500', max: 500 },
  { label: '501–1,000', max: 1000 },
  { label: '1,000+', max: Infinity },
];

/**
 * Dashboard figures for one set of events. Counts are the actual numbers
 * recorded; with { estimates: true } exhibitions are scaled to their
 * estimate (counted × 0.8 × days) instead. Breakdowns use
 * only records where that breakdown was recorded; the rest of the people go
 * to "notRecorded", so every breakdown still adds up to the total.
 */
function summarizeParticipants(events = [], { estimates = false } = {}) {
  const add = (map, key, n) => map.set(key, (map.get(key) || 0) + n);
  const out = {
    events: events.length, total: 0, needsReview: 0,
    // Exhibitions among these events: actual people counted and their estimate.
    exhibitions: { events: 0, counted: 0, estimated: 0 },
    sex: { male: 0, female: 0, notRecorded: 0 },
    age: { age18to24: 0, age25to35: 0, age36plus: 0, notRecorded: 0, estimated: 0 },
    nationality: { ugandan: 0, refugee: 0, foreigner: 0, notRecorded: 0 },
    disability: { yes: 0, notRecorded: 0 },
    context: { humanitarian: 0, development: 0 },
    audience: { academia: 0, religious: 0, cultural: 0, general_public: 0, notRecorded: 0 },
  };
  // District and month rows also split people by sex (women / men / not recorded).
  const groupRow = () => ({ people: 0, events: 0, female: 0, male: 0, sexNotRecorded: 0 });
  const addTo = (map, key, e, t, sexRecorded) => {
    const row = map.get(key) || groupRow();
    row.people += t;
    row.events += 1;
    if (sexRecorded) { row.female += e.female || 0; row.male += e.male || 0; } else row.sexNotRecorded += t;
    map.set(key, row);
  };
  const byDistrict = new Map();
  const byType = new Map();
  const byMonth = new Map();
  const bySize = SIZE_BANDS.map((b) => ({ label: b.label, events: 0, people: 0 }));
  for (const raw of events) {
    const e = estimates ? scaleForReach(raw) : raw;
    const t = e.total || 0;
    out.total += t;
    if (raw.isExhibition) { out.exhibitions.events += 1; out.exhibitions.counted += raw.total || 0; out.exhibitions.estimated += peopleReached(raw); }
    const band = bySize[SIZE_BANDS.findIndex((b) => t <= b.max)];
    band.events += 1;
    band.people += t;
    if (e.reviewStatus === 'needs_review') out.needsReview += 1;
    const skip = (g) => (e.notRecorded || []).includes(g);
    if (skip('sex')) out.sex.notRecorded += t; else { out.sex.male += e.male || 0; out.sex.female += e.female || 0; }
    if (skip('age')) out.age.notRecorded += t;
    else {
      out.age.age18to24 += e.age18to24 || 0; out.age.age25to35 += e.age25to35 || 0; out.age.age36plus += e.age36plus || 0;
      if (e.ageSplitEstimated) out.age.estimated += t;
    }
    if (skip('nationality')) out.nationality.notRecorded += t;
    else { out.nationality.ugandan += e.ugandan || 0; out.nationality.refugee += e.refugee || 0; out.nationality.foreigner += e.foreigner || 0; }
    if (skip('disability')) out.disability.notRecorded += t; else out.disability.yes += e.disabilityYes || 0;
    out.context[e.context === 'humanitarian' ? 'humanitarian' : 'development'] += t;
    out.audience[e.audience in out.audience && e.audience !== 'notRecorded' ? e.audience : 'notRecorded'] += t;
    addTo(byDistrict, e.district, e, t, !skip('sex'));
    add(byType, e.engagementType, t);
    addTo(byMonth, monthOf(e.activityDate), e, t, !skip('sex'));
  }
  const rows = (map, key) => [...map.entries()].map(([k, people]) => ({ [key]: k, people }));
  const groupRows = (map, key) => [...map.entries()].map(([k, row]) => ({ [key]: k, ...row }));
  out.byDistrict = groupRows(byDistrict, 'district').sort((a, b) => b.people - a.people || a.district.localeCompare(b.district));
  out.bySize = bySize;
  out.byType = rows(byType, 'type').map((r) => ({ ...r, label: participantLabel('engagementType', r.type) })).sort((a, b) => b.people - a.people);
  out.byMonth = groupRows(byMonth, 'month').sort((a, b) => a.month.localeCompare(b.month));
  return out;
}

/** Split events by source and summarise each; the two are never added together. */
function summarizeParticipantLog(events = []) {
  return {
    nrep: summarizeParticipants(events.filter((e) => e.source !== 'third_party')),
    thirdParty: summarizeParticipants(events.filter((e) => e.source === 'third_party')),
  };
}

/**
 * Who may fill in the participant log.
 *  - canAdd:  project managers; anyone else on the team (not viewers or client
 *             contacts), unless data owners are named for that kind of record.
 *  - canEdit: managers edit everything, named data owners their kind of record,
 *             Team Leads everything while nobody is named, and everyone the
 *             entries they added themselves. The quality assurance person
 *             (publish tick) edits everything, to check it before publishing.
 */
function participantRights({ access, owners, accountId }) {
  const named = (ctx) => owners[ctx]?.length > 0;
  const isOwner = (ctx) => Boolean(owners[ctx]?.includes(accountId));
  const canAdd = (ctx) => Boolean(access.canManage || (access.canContribute && (!named(ctx) || isOwner(ctx))));
  const canEdit = (event) => {
    const ctx = event.context || 'development';
    if (!canAdd(ctx)) return false;
    return Boolean(access.canManage || access.canPublish || isOwner(ctx) || access.canWrite || event.createdBy === accountId);
  };
  return { canAdd, canEdit };
}

module.exports = {
  participantRights,
  PARTICIPANT_OPTIONS, COUNT_KEYS, GROUP_PARTS, SIZE_BANDS, EXHIBITION_FACTOR, EXHIBITION_MIN_DAYS, EXHIBITION_MAX_DAYS, ParticipantValidationError,
  exhibitionDays, peopleReached, scaleForReach,
  participantValues, participantLabel, validateParticipantEvent, countIssues,
  splitBelow35, roundKeepingSum, summarizeParticipants, summarizeParticipantLog,
};
