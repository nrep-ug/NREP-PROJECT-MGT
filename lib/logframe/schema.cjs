/**
 * Project logframe collections.
 *
 * Additive-only: deployed with
 *   npm run schema:logframe              (read-only plan)
 *   npm run schema:logframe -- --apply   (create what is missing)
 *
 * Private collections (document security on, no permissions): read and
 * written only by the server API under /api/projects/[id]/logframe.
 * No personal data: "responsible" holds a role (e.g. "Project Manager"),
 * "partners" holds organisations.
 */

const { LEVELS, STATUSES, CURRENCIES, LIMITS } = require('./logframeDomain');

const collectionId = (envKey, fallback) => process.env[envKey] || fallback;

const LOGFRAME_COLLECTION_IDS = Object.freeze({
  ITEMS: collectionId('NEXT_PUBLIC_APPWRITE_COL_LOGFRAME_ITEMS', 'pms_logframe_items'),
  INDICATORS: collectionId('NEXT_PUBLIC_APPWRITE_COL_LOGFRAME_INDICATORS', 'pms_logframe_indicators'),
  LINE_NOTES: collectionId('NEXT_PUBLIC_APPWRITE_COL_LOGFRAME_LINE_NOTES', 'pms_logframe_line_notes'),
});

const LOGFRAME_COLLECTION_DEFINITIONS = Object.freeze([
  {
    // One row per pathway / outcome / output / activity of a project's logframe.
    id: LOGFRAME_COLLECTION_IDS.ITEMS,
    name: 'Logframe Items',
    attrs: [
      { key: 'projectId', type: 'string', size: 64, required: true },
      { key: 'code', type: 'string', size: LIMITS.code, required: true },
      { key: 'parentCode', type: 'string', size: LIMITS.code },
      { key: 'level', type: 'enum', elements: LEVELS, required: true },
      // The donor's own name for the level ("Outcome Area", "Task", "Pathway").
      { key: 'levelLabel', type: 'string', size: LIMITS.levelLabel },
      { key: 'title', type: 'string', size: LIMITS.title, required: true },
      // Long narrative (up to 20,000 characters) is stored as text, off the row.
      { key: 'description', type: 'string', size: LIMITS.description },
      { key: 'deliverable', type: 'string', size: LIMITS.deliverable },
      { key: 'partners', type: 'string', size: LIMITS.partners },
      { key: 'resources', type: 'string', size: LIMITS.resources },
      { key: 'meansOfVerification', type: 'string', size: LIMITS.meansOfVerification },
      { key: 'responsible', type: 'string', size: LIMITS.responsible },
      { key: 'status', type: 'enum', elements: STATUSES, default: 'not_started' },
      { key: 'budgetAmount', type: 'float', min: 0 },
      { key: 'budgetCurrency', type: 'enum', elements: CURRENCIES },
      { key: 'plannedMonths', type: 'string', size: 7, array: true },
      // Indicator codes an activity contributes to (they live on its output/outcome).
      { key: 'indicatorRefs', type: 'string', size: 40, array: true },
      { key: 'sortOrder', type: 'integer', min: 0, max: 100000, default: 0 },
      { key: 'source', type: 'string', size: 200 },
      { key: 'updatedBy', type: 'string', size: 64 },
    ],
    indexes: [
      { key: 'uq_project_code', type: 'unique', attrs: ['projectId', 'code'] },
      { key: 'idx_project', type: 'key', attrs: ['projectId'] },
    ],
  },
  {
    // Indicators defined on outcomes and outputs (e.g. "1.1.1.a Number of …").
    id: LOGFRAME_COLLECTION_IDS.INDICATORS,
    name: 'Logframe Indicators',
    attrs: [
      { key: 'projectId', type: 'string', size: 64, required: true },
      { key: 'itemCode', type: 'string', size: LIMITS.code, required: true },
      { key: 'code', type: 'string', size: 40, required: true },
      { key: 'statement', type: 'string', size: LIMITS.indicatorStatement, required: true },
      // Filled in later steps: unit, baseline and target per indicator.
      { key: 'unit', type: 'string', size: 60 },
      { key: 'baseline', type: 'float' },
      { key: 'target', type: 'float' },
      { key: 'targetText', type: 'string', size: 300 },
      { key: 'sortOrder', type: 'integer', min: 0, max: 1000, default: 0 },
    ],
    indexes: [
      { key: 'uq_project_code', type: 'unique', attrs: ['projectId', 'code'] },
      { key: 'idx_project', type: 'key', attrs: ['projectId'] },
    ],
  },
  {
    // Status and comment for one budget line of an activity in the detailed
    // budget (lineKey = budgetItemKey of the line's detail). Budget viewers only.
    id: LOGFRAME_COLLECTION_IDS.LINE_NOTES,
    name: 'Logframe Budget Line Notes',
    attrs: [
      { key: 'projectId', type: 'string', size: 64, required: true },
      { key: 'itemId', type: 'string', size: 64, required: true },
      { key: 'lineKey', type: 'string', size: 40, required: true },
      { key: 'status', type: 'string', size: 30 },
      { key: 'comment', type: 'string', size: LIMITS.lineComment },
      { key: 'updatedBy', type: 'string', size: 64 },
      { key: 'updatedByName', type: 'string', size: 120 },
    ],
    indexes: [
      { key: 'uq_item_line', type: 'unique', attrs: ['itemId', 'lineKey'] },
      { key: 'idx_project', type: 'key', attrs: ['projectId'] },
    ],
  },
]);

module.exports = { LOGFRAME_COLLECTION_IDS, LOGFRAME_COLLECTION_DEFINITIONS };
