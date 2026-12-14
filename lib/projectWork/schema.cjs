/**
 * Project totals kept private, and activities linked to the logframe.
 * Additive; deployed together with the logframe tables:
 *   npm run schema:logframe              (read-only plan)
 *   npm run schema:logframe -- --apply
 */
const { CORE_FINANCE_COLLECTION_IDS } = require('../financeSchema.cjs');

const PROJECT_BUDGETS_COLLECTION_ID = process.env.NEXT_PUBLIC_APPWRITE_COL_PROJECT_BUDGETS || 'pms_project_budgets';

const PROJECT_WORK_TARGETS = Object.freeze([
  {
    // One row per project (its id is the project id). Private: the project
    // record itself is readable by the whole organization.
    id: PROJECT_BUDGETS_COLLECTION_ID,
    name: 'Project Budgets',
    attrs: [
      { key: 'amount', type: 'float', min: 0 },
      { key: 'updatedBy', type: 'string', size: 64 },
    ],
    indexes: [],
  },
  {
    id: CORE_FINANCE_COLLECTION_IDS.MILESTONES,
    name: 'Activity Schedules',
    mustAlreadyExist: true,
    attrs: [
      // Account ids of the people responsible (same convention as tasks).
      { key: 'assignedTo', type: 'string', size: 64, array: true },
      { key: 'logframeItemId', type: 'string', size: 64 },
    ],
    indexes: [{ key: 'idx_logframe_item', type: 'key', attrs: ['logframeItemId'] }],
  },
]);

module.exports = { PROJECT_BUDGETS_COLLECTION_ID, PROJECT_WORK_TARGETS };
