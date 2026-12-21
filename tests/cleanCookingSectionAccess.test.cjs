const test = require('node:test');
const assert = require('node:assert/strict');
const { SECTION_KEYS, canUseSection, cleanSections, dashboardEvent, hasFullAccess, sectionsFor } = require('../lib/cleanCooking/sectionAccess');

test('section access: admins, org managers and project owner/manager/lead see every section', () => {
  assert.equal(hasFullAccess({ isAdmin: true }, []), true);
  assert.equal(hasFullAccess({ isManager: true }, ['member']), true);
  for (const role of ['owner', 'manager', 'lead']) assert.equal(hasFullAccess({}, ['member', role]), true);
  assert.equal(hasFullAccess({}, ['member']), false);
  assert.equal(hasFullAccess({}, ['member', 'contributor']), false);
  assert.deepEqual(sectionsFor({ full: true, record: { sections: [] } }), SECTION_KEYS);
});

test('section access: a saved record rules, even when it is empty', () => {
  assert.deepEqual(sectionsFor({ full: false, record: { sections: ['champions', 'hubs'] }, hasEntered: true }), ['champions', 'hubs']);
  assert.deepEqual(sectionsFor({ full: false, record: { sections: [] }, hasEntered: true }), []);
});

test('section access: day one, people who logged participants keep the participant log', () => {
  assert.deepEqual(sectionsFor({ full: false, record: null, hasEntered: true }), ['participants']);
  assert.deepEqual(sectionsFor({ full: false, record: null, hasEntered: false }), []);
});

test('section access: unknown and repeated keys are dropped, in the standard order', () => {
  assert.deepEqual(cleanSections(['hubs', 'bogus', 'participants', 'hubs', null]), ['participants', 'hubs']);
  assert.deepEqual(cleanSections('participants'), []);
});

test('section access: a route can accept any one of several sections', () => {
  assert.equal(canUseSection(['sales'], ['companies', 'sales']), true);
  assert.equal(canUseSection(['hubs'], 'companies'), false);
  assert.equal(canUseSection([], null), true);
});

test('section access: dashboard-only events keep numbers, not people or places', () => {
  const event = {
    $id: 'e1', projectId: 'p', activityDate: '2026-12-10', district: 'Nakasongola', venue: 'Palace', eventName: 'Launch',
    description: 'x', responsiblePerson: 'Someone', reviewNotes: 'n', createdBy: 'u1', updatedBy: 'u1', enteredBy: 'A B',
    isMine: true, canEdit: true, total: 10, male: 6, female: 4, age18to24: 1, refugee: 0, audience: 'religious', source: 'nrep',
  };
  const out = dashboardEvent(event);
  for (const key of ['venue', 'eventName', 'description', 'responsiblePerson', 'reviewNotes', 'createdBy', 'updatedBy', 'enteredBy', 'isMine', 'canEdit']) assert.equal(key in out, false, key);
  assert.equal(out.total, 10);
  assert.equal(out.female, 4);
  assert.equal(out.district, 'Nakasongola');
  assert.equal(out.audience, 'religious');
  assert.equal(out.activityDate, '2026-12-10');
});
