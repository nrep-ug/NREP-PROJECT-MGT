/**
 * Server only: a project's approved total. It lives in a private table,
 * because everyone in the organization can read the project record. Projects
 * not moved yet (scripts/move-project-budgets.js) still have it on the record.
 */
import { adminDatabases, adminTeams, COLLECTIONS, DB_ID, Query } from '@/lib/appwriteAdmin';
import { canSeeBudget } from '@/lib/budgetAccess';
import { HttpError } from '@/lib/serverAuth';
import { PROJECT_BUDGETS_COLLECTION_ID } from '@/lib/projectWork/schema.cjs';

/** The projects with budgetAmount filled in from the private table. */
export async function attachBudgets(projects) {
  const amounts = new Map();
  for (let i = 0; i < projects.length; i += 100) {
    try {
      const { documents } = await adminDatabases.listDocuments(DB_ID, PROJECT_BUDGETS_COLLECTION_ID, [
        Query.equal('$id', projects.slice(i, i + 100).map((p) => p.$id)), Query.limit(100),
      ]);
      for (const doc of documents) amounts.set(doc.$id, doc.amount);
    } catch (error) {
      if (error?.code !== 404) throw error; // Table not created yet.
    }
  }
  return projects.map((p) => (amounts.has(p.$id) ? { ...p, budgetAmount: amounts.get(p.$id) } : p));
}

export const attachBudget = async (project) => (await attachBudgets([project]))[0];

/** The project record without its total, for general project APIs. */
export function withoutTotal(project) {
  const rest = { ...project };
  delete rest.budgetAmount;
  return rest;
}

export function parseBudgetAmount(value) {
  const amount = value === null || value === '' ? 0 : Number(value);
  if (!Number.isFinite(amount) || amount < 0) throw new HttpError(400, 'The budget must be a number, zero or more.', 'VALIDATION_ERROR');
  return amount;
}

/** Save the total privately and clear it from the project record. */
export async function saveProjectBudget(projectId, amount, accountId) {
  const data = { amount, updatedBy: accountId };
  let onRecord = 0;
  try {
    try {
      await adminDatabases.updateDocument(DB_ID, PROJECT_BUDGETS_COLLECTION_ID, projectId, data);
    } catch (error) {
      if (error?.code !== 404) throw error;
      await adminDatabases.createDocument(DB_ID, PROJECT_BUDGETS_COLLECTION_ID, projectId, data);
    }
  } catch (error) {
    if (error?.code !== 404) throw error;
    onRecord = amount; // Table not created yet: keep it where it was.
  }
  await adminDatabases.updateDocument(DB_ID, COLLECTIONS.PROJECTS, projectId, { budgetAmount: onRecord });
}

export async function deleteProjectBudget(projectId) {
  try {
    await adminDatabases.deleteDocument(DB_ID, PROJECT_BUDGETS_COLLECTION_ID, projectId);
  } catch (error) {
    if (error?.code !== 404) throw error;
  }
}

/** { projectId: amount } for the projects whose money the caller may see. */
export async function visibleBudgets(context) {
  const projects = [];
  let cursor = null;
  for (;;) {
    const page = await adminDatabases.listDocuments(DB_ID, COLLECTIONS.PROJECTS, [
      Query.equal('organizationId', context.organizationId), Query.limit(100), ...(cursor ? [Query.cursorAfter(cursor)] : []),
    ]);
    projects.push(...page.documents);
    if (page.documents.length < 100) break;
    cursor = page.documents.at(-1).$id;
  }
  let visible = projects;
  if (!canSeeBudget(context)) {
    const mine = projects.filter((p) => p.projectTeamId && context.teamIds.includes(p.projectTeamId));
    const allowed = await Promise.all(mine.map(async (p) => {
      const { memberships } = await adminTeams.listMemberships(p.projectTeamId, [Query.equal('userId', context.accountId), Query.limit(1)]);
      return canSeeBudget(context, memberships[0]?.roles || []);
    }));
    visible = mine.filter((_, i) => allowed[i]);
  }
  return Object.fromEntries((await attachBudgets(visible)).map((p) => [p.$id, p.budgetAmount ?? 0]));
}
