/**
 * Who may see a project's money. The server and the screens both use these
 * rules, with the session's `labels` and `financeRoles`.
 */
const seesAllMoney = (session) => Boolean(
  session?.financeRoles?.length || session?.labels?.some((l) => ['admin', 'manager'].includes(l))
);
const holds = (projectRoles, allowed) => projectRoles.some((r) => allowed.includes(r));

/**
 * Budget figures: Finance roles, admins and managers for every project;
 * project owners and managers for their own. Everyone else, Team Leads
 * included, sees the project without amounts or links into Finance.
 */
function canSeeBudget(session, projectRoles = []) {
  return Boolean(session) && (seesAllMoney(session) || holds(projectRoles, ['owner', 'manager']));
}

/** The project's Finance tab (spending and balances): the same people. */
function canOpenFinance(session, projectRoles = []) {
  return Boolean(session) && (seesAllMoney(session) || holds(projectRoles, ['owner', 'manager']));
}

module.exports = { canSeeBudget, canOpenFinance };
