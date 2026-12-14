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
 * project owners, managers and Team Leads for their own. Everyone else sees
 * the project without amounts.
 */
function canSeeBudget(session, projectRoles = []) {
  return Boolean(session) && (seesAllMoney(session) || holds(projectRoles, ['owner', 'manager', 'lead']));
}

/** The project's Finance tab (spending and balances): as above, without Team Leads. */
function canOpenFinance(session, projectRoles = []) {
  return Boolean(session) && (seesAllMoney(session) || holds(projectRoles, ['owner', 'manager']));
}

module.exports = { canSeeBudget, canOpenFinance };
