/**
 * Finance ↔ logframe: the budget items (detailed budget lines) a payment may
 * name. A Finance budget line belongs to a project activity; when that
 * activity (or the one above it) was set up from the logframe, its logframe
 * activity's detailed budget lines are the choices ("Perdiem for Associates").
 * Choices are [{ key, label }]: payments store the key (budgetItemKey).
 * Server only. No choices → the payment stays on the whole activity.
 */
import { adminDatabases, COLLECTIONS, DB_ID, Query } from '@/lib/appwriteAdmin';
import { LOGFRAME_COLLECTION_IDS } from './schema.cjs';
import { parseBudgetLines } from './logframeDomain';
import { budgetItemsOf } from './actuals';

const missing = (error) => error?.code === 404;

async function listAllIn(collection, queries) {
  const out = [];
  let cursor = null;
  for (;;) {
    const page = await adminDatabases.listDocuments(DB_ID, collection, [...queries, Query.limit(100), ...(cursor ? [Query.cursorAfter(cursor)] : [])]);
    out.push(...page.documents);
    if (page.documents.length < 100) return out;
    cursor = page.documents[page.documents.length - 1].$id;
  }
}

/** { activityId: [{ key, label: 'Perdiem for Associates' }, …] } for a project's activities. */
export async function budgetItemsByActivity(projectId) {
  let activities;
  let items;
  try {
    [activities, items] = await Promise.all([
      listAllIn(COLLECTIONS.MILESTONES, [Query.equal('projectId', projectId)]),
      listAllIn(LOGFRAME_COLLECTION_IDS.ITEMS, [Query.equal('projectId', projectId), Query.equal('level', 'activity')]),
    ]);
  } catch (error) {
    if (missing(error)) return {};
    throw error;
  }
  const itemsById = new Map(items.map((i) => [i.$id, i]));
  const byId = new Map(activities.map((a) => [a.$id, a]));
  const out = {};
  for (const activity of activities) {
    // The activity itself, or the one above it, may be the logframe-linked one.
    let current = activity;
    const seen = new Set();
    while (current && !current.logframeItemId && !seen.has(current.$id)) {
      seen.add(current.$id);
      current = byId.get(current.parentActivityId);
    }
    const item = current?.logframeItemId ? itemsById.get(current.logframeItemId) : null;
    const choices = item ? budgetItemsOf(parseBudgetLines(item)) : [];
    if (choices.length) out[activity.$id] = choices;
  }
  return out;
}

/** The budget items a payment against this project activity may name. */
export async function budgetItemsForActivity(projectId, activityId) {
  if (!activityId) return [];
  return (await budgetItemsByActivity(projectId))[activityId] || [];
}
