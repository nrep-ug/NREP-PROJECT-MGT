/**
 * Who may open which Clean Cooking section.
 *
 * Everyone on the project team sees the Dashboard (totals only). The other
 * sections open only for people they are assigned to; admins, organisation
 * managers and the project's owner, manager or lead have them all.
 *
 * Pure functions, unit tested in tests/cleanCookingSectionAccess.test.cjs.
 */

const SECTION_KEYS = Object.freeze(['participants', 'field', 'figures', 'sales', 'companies', 'champions', 'hubs']);

const SECTION_LABELS = Object.freeze({
  participants: 'Participant log',
  field: 'Field reports',
  figures: 'Sales figures',
  sales: 'Company sales',
  companies: 'Companies',
  champions: 'Champions',
  hubs: 'Hubs',
});

const FULL_ACCESS_ROLES = Object.freeze(['owner', 'manager', 'lead']);

/** Admins, organisation managers and the project's owner/manager/lead see every section. */
function hasFullAccess(context = {}, projectRoles = []) {
  return Boolean(context.isAdmin || context.isManager || projectRoles.some((r) => FULL_ACCESS_ROLES.includes(r)));
}

/** Known keys only, no repeats, in the standard order. */
function cleanSections(list) {
  if (!Array.isArray(list)) return [];
  return SECTION_KEYS.filter((key) => list.includes(key));
}

/**
 * The sections a person may open.
 * A saved record always rules (an empty one means dashboard only). With no
 * record yet, people who have logged participant events keep the participant log.
 */
function sectionsFor({ full = false, record = null, hasEntered = false } = {}) {
  if (full) return [...SECTION_KEYS];
  if (record) return cleanSections(record.sections);
  return hasEntered ? ['participants'] : [];
}

/** Does the person have the section (or any one of several)? No section needed → true. */
function canUseSection(sections = [], need = null) {
  if (!need) return true;
  const wanted = Array.isArray(need) ? need : [need];
  return wanted.some((key) => sections.includes(key));
}

// Participant event fields the dashboard charts need besides the numbers.
const DASHBOARD_EVENT_FIELDS = new Set([
  '$id', 'projectId', 'activityDate', 'startDate', 'endDate', 'recordedOn', 'district', 'source', 'context',
  'engagementType', 'audience', 'isExhibition', 'ageSplitEstimated', 'logframeCode', 'activityId', 'reviewStatus',
]);

/** A participant event cut down to what the dashboard needs: no names, venues, notes or who entered it. */
function dashboardEvent(event) {
  const out = {};
  for (const [key, value] of Object.entries(event || {})) {
    if (DASHBOARD_EVENT_FIELDS.has(key) || typeof value === 'number') out[key] = value;
  }
  return out;
}

module.exports = { FULL_ACCESS_ROLES, SECTION_KEYS, SECTION_LABELS, canUseSection, cleanSections, dashboardEvent, hasFullAccess, sectionsFor };
