const test = require('node:test');
const assert = require('node:assert/strict');
const {
  validateParticipantEvent, splitBelow35, roundKeepingSum, summarizeParticipantLog, ParticipantValidationError,
} = require('../lib/cleanCooking/participantDomain');

const base = {
  source: 'nrep', engagementType: 'awareness_outreach', activityDate: '2025-08-27', district: 'Bukedea',
  total: 139, male: 72, female: 67, age18to24: 23, age25to35: 57, age36plus: 59,
  ugandan: 139, refugee: 0, foreigner: 0, disabilityYes: 5,
};

test('a consistent event passes and keeps its numbers', () => {
  const { record, issues } = validateParticipantEvent(base);
  assert.equal(issues.length, 0);
  assert.equal(record.total, 139);
  assert.equal(record.context, 'development');
  assert.deepEqual(record.notRecorded, []);
});

test('the form refuses breakdowns that do not add up to the total', () => {
  assert.throws(() => validateParticipantEvent({ ...base, male: 71 }), /Male \+ female add up to 138, not 139/);
  assert.throws(() => validateParticipantEvent({ ...base, age36plus: 1 }), /Age groups/);
  assert.throws(() => validateParticipantEvent({ ...base, refugee: 3 }), /Ugandans \+ refugees \+ foreigners/);
  assert.throws(() => validateParticipantEvent({ ...base, disabilityYes: 140 }), /can't be more than the total/);
});

test('a breakdown marked not recorded is not checked', () => {
  const { issues } = validateParticipantEvent({ ...base, age18to24: 0, age25to35: 0, age36plus: 0, notRecorded: ['age'] });
  assert.equal(issues.length, 0);
});

test('imports keep reported numbers and return the problems instead of failing', () => {
  const { record, issues } = validateParticipantEvent({ ...base, male: 56, female: 125, total: 182, age18to24: 109, age25to35: 57, age36plus: 16, ugandan: 182 }, { strict: false });
  assert.equal(record.male, 56);
  assert.deepEqual(issues.map((i) => i.group), ['sex']);
});

test('refugee men + women must match refugees when given', () => {
  const humanitarian = { ...base, context: 'humanitarian', ugandan: 39, refugee: 100, maleRefugee: 40, femaleRefugee: 59 };
  assert.throws(() => validateParticipantEvent(humanitarian), /Refugee men \+ women add up to 99, not 100/);
  assert.doesNotThrow(() => validateParticipantEvent({ ...humanitarian, femaleRefugee: 60 }));
});

test('partner events need a name; "other" needs a type name; bad input is rejected', () => {
  assert.throws(() => validateParticipantEvent({ ...base, source: 'third_party' }), /name of the partner event/);
  assert.throws(() => validateParticipantEvent({ ...base, engagementType: 'other' }), /Name the type/);
  assert.throws(() => validateParticipantEvent({ ...base, activityDate: '27/08/2025' }), /date the activity was held/);
  assert.throws(() => validateParticipantEvent({ ...base, male: 7.5 }), ParticipantValidationError);
});

test('below-35 split and rounding keep whole people and the same sum', () => {
  assert.deepEqual(splitBelow35(39), { age18to24: 15, age25to35: 24 });
  const rounded = roundKeepingSum([14.82, 24.18, 13]);
  assert.equal(rounded.reduce((n, v) => n + v, 0), 52);
  assert.ok(rounded.every(Number.isInteger));
});

test('summary keeps NREP and partner events apart and puts unrecorded people in their own bucket', () => {
  const events = [
    { ...base, source: 'nrep', notRecorded: [] },
    { ...base, source: 'nrep', district: 'Tororo', total: 183, male: 97, female: 86, disabilityYes: 0, notRecorded: ['disability'], reviewStatus: 'needs_review' },
    { ...base, source: 'third_party', total: 6000, notRecorded: ['age', 'nationality'] },
  ];
  const { nrep, thirdParty } = summarizeParticipantLog(events);
  assert.equal(nrep.events, 2);
  assert.equal(nrep.total, 322);
  assert.equal(nrep.disability.yes, 5);
  assert.equal(nrep.disability.notRecorded, 183);
  assert.equal(nrep.needsReview, 1);
  assert.equal(nrep.byDistrict[0].district, 'Tororo');
  assert.equal(thirdParty.total, 6000);
  assert.equal(thirdParty.age.notRecorded, 6000);
});

test('new events must name their activity (logframe code or project activity); imports need not', () => {
  assert.throws(() => validateParticipantEvent(base, { requireActivity: true }), /activity this event/);
  assert.equal(validateParticipantEvent({ ...base, logframeCode: ' 2.4.1.1 ' }, { requireActivity: true }).record.logframeCode, '2.4.1.1');
  assert.throws(() => validateParticipantEvent({ ...base, logframeCode: '2.4; drop' }), /logframe code/);
  assert.equal(validateParticipantEvent(base).record.logframeCode, null);
  assert.equal(validateParticipantEvent({ ...base, activityId: 'act1' }, { requireActivity: true }).record.activityId, 'act1');
  assert.equal(validateParticipantEvent(base).record.activityId, null);
});

test('end date: optional, never before the start, same day means one-day event', () => {
  assert.equal(validateParticipantEvent({ ...base, endDate: '2025-08-29' }).record.endDate, '2025-08-29');
  assert.equal(validateParticipantEvent({ ...base, endDate: '2025-08-27' }).record.endDate, null);
  assert.equal(validateParticipantEvent({ ...base, endDate: '' }).record.endDate, null);
  assert.throws(() => validateParticipantEvent({ ...base, endDate: '2025-08-26' }), /before the start date/);
});

test('event sizes are banded for the histogram, and districts count their events', () => {
  const ev = (total, district) => ({ ...base, total, district, source: 'nrep' });
  const { nrep } = summarizeParticipantLog([ev(14, 'Kabale'), ev(50, 'Kabale'), ev(51, 'Gulu'), ev(1480, 'Kampala')]);
  assert.deepEqual(nrep.bySize.map((b) => b.events), [2, 1, 0, 0, 0, 1]);
  assert.equal(nrep.bySize[0].people, 64);
  const kabale = nrep.byDistrict.find((d) => d.district === 'Kabale');
  assert.deepEqual([kabale.people, kabale.events], [64, 2]);
});

test('event span: the activity date must fall between start and end', () => {
  const ok = validateParticipantEvent({ ...base, startDate: '2025-08-26', endDate: '2025-08-28' }).record;
  assert.deepEqual([ok.startDate, ok.endDate], ['2025-08-26', '2025-08-28']);
  assert.throws(() => validateParticipantEvent({ ...base, startDate: '2025-08-28', endDate: '2025-08-30' }), /must fall between/);
});

test('district and month rows split people into women, men and not recorded', () => {
  const { nrep } = summarizeParticipantLog([
    { ...base, district: 'Gulu', activityDate: '2025-08-01' },
    { ...base, district: 'Gulu', activityDate: '2025-08-20', total: 50, male: 0, female: 0, notRecorded: ['sex'] },
  ]);
  const gulu = nrep.byDistrict[0];
  assert.deepEqual([gulu.people, gulu.events, gulu.female, gulu.male, gulu.sexNotRecorded], [189, 2, 67, 72, 50]);
  assert.equal(gulu.female + gulu.male + gulu.sexNotRecorded, gulu.people);
  assert.equal(nrep.byMonth[0].month, '2025-08');
  assert.equal(nrep.byMonth[0].sexNotRecorded, 50);
});

test('exhibitions: NREP only, need first and last day, counted inside the NREP total', () => {
  const expo = { ...base, isExhibition: true, exhibitionDays: 3, engagementType: 'exhibition_demo', activityDate: '2025-10-20' };
  assert.equal(validateParticipantEvent(expo).record.isExhibition, true);
  assert.throws(() => validateParticipantEvent({ ...expo, source: 'third_party', eventName: 'Expo' }), /NREP activities only/);
  assert.throws(() => validateParticipantEvent({ ...expo, exhibitionDays: '' }), /number of days/);
  assert.throws(() => validateParticipantEvent({ ...expo, exhibitionDays: 0 }), /number of days/);
  assert.throws(() => validateParticipantEvent({ ...expo, exhibitionDays: 1 }), /from 2 to 9/);
  assert.throws(() => validateParticipantEvent({ ...expo, exhibitionDays: 10 }), /from 2 to 9/);
  assert.equal(validateParticipantEvent({ ...expo, exhibitionDays: 9 }).record.exhibitionDays, 9);
  assert.equal(validateParticipantEvent(expo).record.exhibitionDays, 3);
  // Imports may lack the days.
  assert.equal(validateParticipantEvent({ ...expo, exhibitionDays: null }, { strict: false }).record.isExhibition, true);
  assert.equal(validateParticipantEvent(base).record.isExhibition, false);

  const { nrep } = summarizeParticipantLog([
    { ...base, total: 100, male: 50, female: 50 },
    { ...expo, total: 1898, male: 676, female: 1222 },
  ]);
  // Default: the numbers actually recorded; the estimate is reported beside them.
  assert.equal(nrep.total, 100 + 1898);
  assert.equal(nrep.events, 2);
  assert.deepEqual(nrep.exhibitions, { events: 1, counted: 1898, estimated: 4555 });
  // Estimates view: 1,898 × 0.8 × 3 days = 4,555; breakdowns scale with it.
  const { summarizeParticipants } = require('../lib/cleanCooking/participantDomain');
  const est = summarizeParticipants([{ ...expo, total: 1898, male: 676, female: 1222, age18to24: 342, age25to35: 607, age36plus: 949, ugandan: 1898 }], { estimates: true });
  assert.equal(est.total, 4555);
  assert.equal(est.sex.male + est.sex.female, 4555);
});

test('exhibition reach: counted × 0.8 × days, both ends included; 1 day without a span', () => {
  const { peopleReached, exhibitionDays } = require('../lib/cleanCooking/participantDomain');
  const expo = { isExhibition: true, total: 2500, startDate: '2026-10-19', endDate: '2026-10-22' };
  assert.equal(exhibitionDays(expo), 4);
  assert.equal(peopleReached(expo), 8000);
  assert.equal(peopleReached({ ...expo, startDate: null, endDate: null }), 2000);
  assert.equal(peopleReached({ ...expo, isExhibition: false }), 2500);
  // The days entered win over the dates.
  assert.equal(peopleReached({ ...expo, exhibitionDays: 7 }), 14000);
  assert.equal(peopleReached({ isExhibition: true, total: 10, startDate: '2025-10-20', endDate: '2025-10-20' }), 8);
});

test('participant log rights: team members add and change their own; owners and managers more', () => {
  const { participantRights } = require('../lib/cleanCooking/participantDomain');
  const nobody = { humanitarian: [], development: [] };
  const mine = { context: 'development', createdBy: 'me' };
  const theirs = { context: 'development', createdBy: 'someone' };
  const rights = (access, owners = nobody) => participantRights({ access, owners, accountId: 'me' });

  const member = rights({ canContribute: true });
  assert.equal(member.canAdd('development'), true);
  assert.equal(member.canEdit(mine), true);
  assert.equal(member.canEdit(theirs), false);

  const viewer = rights({ canContribute: false });
  assert.equal(viewer.canAdd('development'), false);
  assert.equal(viewer.canEdit(mine), false);

  assert.equal(rights({ canContribute: true, canWrite: true }).canEdit(theirs), true);

  // Once data owners are named, only they (and managers) touch those records.
  const named = { humanitarian: [], development: ['someone'] };
  const lead = rights({ canContribute: true, canWrite: true }, named);
  assert.equal(lead.canAdd('development'), false);
  assert.equal(lead.canEdit(mine), false);
  assert.equal(lead.canAdd('humanitarian'), true);
  assert.equal(rights({ canContribute: true }, { ...named, development: ['me'] }).canEdit(theirs), true);
  assert.equal(rights({ canContribute: true, canManage: true }, named).canEdit(theirs), true);
});

test('category: academia, religious, cultural or general public (optional)', () => {
  assert.equal(validateParticipantEvent({ ...base, audience: 'religious' }).record.audience, 'religious');
  assert.equal(validateParticipantEvent(base).record.audience, null, 'older entries have none');
  assert.throws(() => validateParticipantEvent({ ...base, audience: 'sports' }), /category/);
  const s = summarizeParticipantLog([
    { ...base, audience: 'academia', total: 100 },
    { ...base, audience: 'general_public', total: 40 },
    { ...base, total: 10 },
  ]).nrep;
  assert.deepEqual(s.audience, { academia: 100, religious: 0, cultural: 0, general_public: 40, notRecorded: 10 });
});

test('place: a sub-county code sets the district; unknown codes are refused', () => {
  const { districtByName, countiesIn, subcountiesIn } = require('../lib/cleanCooking/adminUnits');
  const lwampanga = subcountiesIn(countiesIn(districtByName('Nakasongola').code)[0].code).find((s) => s.name === 'Lwampanga');
  const { record } = validateParticipantEvent({ ...base, district: 'Kampala', subcountyCode: lwampanga.code });
  assert.equal(record.subcountyCode, lwampanga.code);
  assert.equal(record.district, 'Nakasongola');
  assert.equal(record.placeOther, null);
  assert.throws(() => validateParticipantEvent({ ...base, subcountyCode: 'UGA.999.1' }), /sub-county from the list/);
});

test('place: new events need a sub-county or a typed place; old ones may have neither', () => {
  assert.throws(() => validateParticipantEvent(base, { requirePlace: true }), /sub-county/);
  const typed = validateParticipantEvent({ ...base, placeOther: 'Kiryandongo settlement, cluster K' }, { requirePlace: true }).record;
  assert.equal(typed.placeOther, 'Kiryandongo settlement, cluster K');
  assert.equal(typed.subcountyCode, null);
  assert.equal(validateParticipantEvent(base).record.subcountyCode, null);
});

test('participant rights: the quality assurance person can open and correct anyone\'s event', () => {
  const { participantRights } = require('../lib/cleanCooking/participantDomain');
  const theirs = { context: 'development', createdBy: 'someone' };
  const qa = participantRights({ access: { canContribute: true, canPublish: true }, owners: { humanitarian: [], development: [] }, accountId: 'me' });
  assert.equal(qa.canEdit(theirs), true);
  const plain = participantRights({ access: { canContribute: true }, owners: { humanitarian: [], development: [] }, accountId: 'me' });
  assert.equal(plain.canEdit(theirs), false);
});
