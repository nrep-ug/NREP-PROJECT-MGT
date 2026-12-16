import { NextResponse } from 'next/server';
import { adminDatabases, COLLECTIONS, DB_ID, ID, Query } from '@/lib/appwriteAdmin';
import { apiErrorResponse, HttpError, requireAuthenticatedContext } from '@/lib/serverAuth';
import { listAll, readBody, resolveProjectAccess } from '@/lib/cleanCooking/service';
import { getProjectDocPermissions } from '@/lib/rbac';
import { cleanAssignees, contributors, explainMissingColumn, namesOf } from '@/lib/projectActivities';
import { LOGFRAME_COLLECTION_IDS } from './schema.cjs';
import { FINANCE_COLLECTION_IDS as FIN } from '@/lib/financeSchema.cjs';
import { actualsByItem } from './actuals';
import { eventsByItem } from './events';
import { cleanLineNote, LineNoteError, lineNotesByItem } from './lineNotes';
import { CLEAN_COOKING_COLLECTION_IDS } from '@/lib/cleanCooking/schema.cjs';
import { canSeeBudget } from '@/lib/budgetAccess';
import { activityFromItem, activityStatusFor, itemStatusFor, planImport, STATUSES, summarizeLogframe, withoutBudget } from './logframeDomain';

export const LF = LOGFRAME_COLLECTION_IDS;
export { readBody, HttpError };

const ITEM_FIELDS = [
  'code', 'parentCode', 'level', 'levelLabel', 'title', 'description', 'deliverable', 'partners', 'resources',
  'meansOfVerification', 'responsible', 'status', 'budgetAmount', 'budgetCurrency', 'plannedMonths', 'indicatorRefs', 'sortOrder',
];

/**
 * Wrap a logframe route: authenticate, check project access, map errors.
 * need: 'read' (project members, managers), 'write' (contributors and up),
 * 'manage' (project owner/manager, admins). access.canViewBudget says whether
 * the caller may see amounts (lib/budgetAccess).
 */
export function logframeHandler(need, handler, { status = 200 } = {}) {
  return async (request, routeContext) => {
    try {
      const context = await requireAuthenticatedContext(request);
      const params = await routeContext.params;
      const access = await resolveProjectAccess(context, params.id);
      const allowed = need === 'read' ? access.canRead : need === 'write' ? access.canWrite : access.canManage;
      access.canViewBudget = canSeeBudget(context, access.projectRoles);
      if (!allowed) throw new HttpError(403, 'You do not have permission for this logframe action.', 'FORBIDDEN');
      const result = await handler({ request, context, params, access });
      if (result instanceof NextResponse) return result;
      return NextResponse.json(result, { status });
    } catch (error) {
      const response = apiErrorResponse(error);
      if (response.status >= 500) console.error('[Logframe API]', error);
      return NextResponse.json(response.body, { status: response.status });
    }
  };
}

/** Items and indicators of a project; { notDeployed: true } before the schema is applied. */
export async function loadLogframe(projectId) {
  try {
    const [items, indicators] = await Promise.all([
      listAll(LF.ITEMS, [Query.equal('projectId', projectId)]),
      listAll(LF.INDICATORS, [Query.equal('projectId', projectId)]),
    ]);
    return { items, indicators, notDeployed: false };
  } catch (error) {
    if (error?.code === 404) return { items: [], indicators: [], notDeployed: true };
    throw error;
  }
}

const projectActivities = (projectId) => listAll(COLLECTIONS.MILESTONES, [Query.equal('projectId', projectId)]);

/** Add to each item its project activity and the people responsible for it. */
/**
 * Approved spending from Finance on each logframe activity, for people who may
 * see budgets. Unchanged logframe if Finance is not set up on the server.
 */
export async function withActuals(projectId, logframe) {
  const byProject = [Query.equal('projectId', projectId)];
  let records;
  try {
    const [activities, budgetLines, expenditures, reallocations, adjustments] = await Promise.all([
      projectActivities(projectId),
      listAll(FIN.BUDGET_LINES, byProject),
      listAll(FIN.EXPENDITURES, byProject),
      listAll(FIN.BUDGET_REALLOCATIONS, byProject),
      listAll(FIN.FINANCE_ADJUSTMENTS, byProject),
    ]);
    records = { activities, budgetLines, expenditures, reallocations, adjustments };
  } catch (error) {
    if (error?.code === 404) return logframe;
    throw error;
  }
  const { byItem, byItemLine, unlinked } = actualsByItem(records);
  return {
    ...logframe,
    items: logframe.items.map((item) => (byItem[item.$id]
      ? { ...item, actualByCurrency: byItem[item.$id], lineActuals: byItemLine[item.$id] || {} }
      : item)),
    spendOutsideLogframe: unlinked,
  };
}

/**
 * Participant-log events under the activity they delivered (by logframe
 * code, or by the project activity set up from it). Run after withActivities.
 * Unchanged logframe if the participant log is not set up on the server.
 */
export async function withEvents(projectId, logframe) {
  let events;
  try {
    events = await listAll(CLEAN_COOKING_COLLECTION_IDS.PARTICIPANT_EVENTS, [Query.equal('projectId', projectId)]);
  } catch (error) {
    if (error?.code === 404) return logframe;
    throw error;
  }
  const byItem = eventsByItem({ items: logframe.items, events });
  return { ...logframe, items: logframe.items.map((item) => (byItem[item.$id] ? { ...item, events: byItem[item.$id] } : item)) };
}

/**
 * Status and comment on each budget line (budget viewers only). Unchanged
 * logframe, with lineNotesReady false, until the schema is applied.
 */
export async function withLineNotes(projectId, logframe) {
  let notes;
  try {
    notes = await listAll(LF.LINE_NOTES, [Query.equal('projectId', projectId)]);
  } catch (error) {
    if (error?.code === 404) return { ...logframe, lineNotesReady: false };
    throw error;
  }
  const byItem = lineNotesByItem(notes);
  return {
    ...logframe,
    lineNotesReady: true,
    items: logframe.items.map((item) => (byItem[item.$id] ? { ...item, lineNotes: byItem[item.$id] } : item)),
  };
}

/** Save the status and/or comment of one budget line; returns the saved note. */
export async function saveLineNote({ projectId, itemId, body, context }) {
  let item;
  try {
    item = await adminDatabases.getDocument(DB_ID, LF.ITEMS, itemId);
  } catch (error) {
    if (error?.code === 404) throw new HttpError(404, 'Logframe item not found.', 'NOT_FOUND');
    throw error;
  }
  if (item.projectId !== projectId) throw new HttpError(404, 'Logframe item not found.', 'NOT_FOUND');
  let note;
  try {
    note = cleanLineNote(item, body);
  } catch (error) {
    if (error instanceof LineNoteError) throw new HttpError(400, error.message, 'VALIDATION_ERROR');
    throw error;
  }
  const data = { ...note, projectId, itemId, updatedBy: context.accountId, updatedByName: String(context.displayName || '').slice(0, 120) };
  try {
    const existing = await adminDatabases.listDocuments(DB_ID, LF.LINE_NOTES, [Query.equal('itemId', itemId), Query.equal('lineKey', note.lineKey), Query.limit(1)]);
    const saved = existing.documents[0]
      ? await adminDatabases.updateDocument(DB_ID, LF.LINE_NOTES, existing.documents[0].$id, data)
      : await adminDatabases.createDocument(DB_ID, LF.LINE_NOTES, ID.unique(), data, []);
    return lineNotesByItem([saved])[itemId][note.lineKey];
  } catch (error) {
    if (error?.code === 404) {
      throw new HttpError(503, 'Budget line comments are not set up on this server yet. Ask an administrator to run: npm run schema:logframe -- --apply', 'NOT_DEPLOYED');
    }
    throw error;
  }
}

export async function withActivities(projectId, logframe) {
  const activities = (await projectActivities(projectId)).filter((a) => a.logframeItemId);
  if (!activities.length) return logframe;
  const names = await namesOf(activities.flatMap((a) => a.assignedTo || []));
  const byItem = new Map(activities.map((a) => [a.logframeItemId, a]));
  return {
    ...logframe,
    items: logframe.items.map((item) => {
      const activity = byItem.get(item.$id);
      return activity
        ? { ...item, activityId: activity.$id, people: (activity.assignedTo || []).map((id) => names[id]).filter(Boolean) }
        : item;
    }),
  };
}

const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/** Create project activities from logframe activities (see the activities route). */
export async function createActivities({ project, requests, accountId }) {
  if (!Array.isArray(requests) || !requests.length) throw new HttpError(400, 'Choose at least one activity.', 'VALIDATION_ERROR');
  if (requests.length > 300) throw new HttpError(400, 'Create at most 300 activities at a time.', 'VALIDATION_ERROR');
  const [{ items }, team, existing] = await Promise.all([
    loadLogframe(project.$id), contributors(project), projectActivities(project.$id),
  ]);
  const byId = new Map(items.filter((i) => i.level === 'activity').map((i) => [i.$id, i]));
  const linked = new Set(existing.map((a) => a.logframeItemId).filter(Boolean));

  // Check everything before creating anything.
  const plans = [];
  for (const req of new Map(requests.map((r) => [String(r?.itemId), r])).values()) {
    const item = byId.get(req?.itemId);
    if (!item) throw new HttpError(400, 'One of the activities is not in this logframe. Refresh the page and try again.', 'VALIDATION_ERROR');
    const planned = activityFromItem(item);
    const startDate = req.startDate === undefined ? planned.startDate : req.startDate || null;
    const dueDate = req.dueDate === undefined ? planned.dueDate : req.dueDate || null;
    if ([startDate, dueDate].some((d) => d && !isDate(d))) throw new HttpError(400, `Activity ${item.code}: use real dates.`, 'VALIDATION_ERROR');
    if (startDate && dueDate && dueDate < startDate) throw new HttpError(400, `Activity ${item.code}: the end date is before the start date.`, 'VALIDATION_ERROR');
    const assignedTo = cleanAssignees(req.assignedTo || [], team);
    if (!linked.has(item.$id)) plans.push({ ...planned, startDate, dueDate, assignedTo, logframeItemId: item.$id });
  }

  const permissions = getProjectDocPermissions(project.organizationId, project.projectTeamId);
  let created = 0;
  for (const plan of plans) {
    try {
      // The id comes from the logframe item, so a double click can't make two.
      await adminDatabases.createDocument(DB_ID, COLLECTIONS.MILESTONES, `lf_${plan.logframeItemId}`.slice(0, 36), {
        projectId: project.$id, components: [], createdBy: accountId, ...plan,
      }, permissions);
      created += 1;
    } catch (error) {
      if (error?.code !== 409) throw explainMissingColumn(error);
    }
  }
  return { created, skipped: requests.length - created };
}

/** An activity's status was changed on its own page: bring the logframe along. */
export async function syncItemStatus(activity, accountId) {
  if (!activity.logframeItemId) return;
  try {
    const item = await adminDatabases.getDocument(DB_ID, LF.ITEMS, activity.logframeItemId);
    const status = itemStatusFor(activity.status, item.status);
    if (item.projectId === activity.projectId && status !== item.status) {
      await adminDatabases.updateDocument(DB_ID, LF.ITEMS, item.$id, { status, updatedBy: accountId });
    }
  } catch (error) {
    if (error?.code !== 404) throw error; // Removed from the logframe since.
  }
}

export function logframeResponse({ items: stored, indicators, notDeployed, spendOutsideLogframe, lineNotesReady }, access, team = []) {
  // Amounts never leave the server for people who may not see them.
  const items = access.canViewBudget ? stored : stored.map(withoutBudget);
  return {
    items,
    indicators,
    summary: summarizeLogframe(items, indicators),
    canImport: Boolean(access.canManage),
    canEditStatus: Boolean(access.canWrite),
    canViewBudget: access.canViewBudget,
    // Finance spending not traced to any logframe activity (budget viewers only).
    spendOutsideLogframe: access.canViewBudget ? spendOutsideLogframe || {} : null,
    lineNotesReady: access.canViewBudget ? lineNotesReady !== false : false,
    team,
    notDeployed,
  };
}

const pick = (item) => Object.fromEntries(ITEM_FIELDS.map((k) => [k, item[k] ?? (Array.isArray(item[k]) ? [] : null)]));
const sameItem = (a, b) => ITEM_FIELDS.every((k) => JSON.stringify(a[k] ?? null) === JSON.stringify(b[k] ?? null));

/**
 * Check a template file and, when apply is set and there are no errors,
 * save it: items are matched by code (created or updated), indicators are
 * replaced. Items missing from the file are removed only with removeMissing.
 */
export async function importLogframe({ projectId, rows, apply, removeMissing, source, accountId }) {
  if (!Array.isArray(rows)) throw new HttpError(400, 'Send the template rows as a list.', 'VALIDATION_ERROR');
  if (rows.length > 2000) throw new HttpError(400, 'The file has more than 2,000 rows.', 'VALIDATION_ERROR');
  const current = await loadLogframe(projectId);
  if (current.notDeployed && apply) throw new HttpError(409, 'The logframe tables are not set up yet. Ask an administrator to run the logframe schema update.', 'NOT_DEPLOYED');
  const plan = planImport(rows, current.items);
  const result = { counts: plan.counts, errors: plan.errors, warnings: plan.warnings, applied: false, notDeployed: current.notDeployed };
  if (!apply || plan.errors.length) return result;

  const existingByCode = new Map(current.items.map((it) => [it.code, it]));
  let created = 0;
  let updated = 0;
  let unchanged = 0;
  for (const item of plan.items) {
    const data = { ...pick(item), source: source ? String(source).slice(0, 200) : null, updatedBy: accountId };
    const existing = existingByCode.get(item.code);
    if (!existing) {
      await adminDatabases.createDocument(DB_ID, LF.ITEMS, ID.unique(), { projectId, ...data });
      created += 1;
    } else if (!sameItem(existing, item)) {
      await adminDatabases.updateDocument(DB_ID, LF.ITEMS, existing.$id, data);
      updated += 1;
    } else unchanged += 1;
  }
  let removed = 0;
  if (removeMissing) {
    const keep = new Set(plan.items.map((it) => it.code));
    for (const old of current.items.filter((it) => !keep.has(it.code))) {
      await adminDatabases.deleteDocument(DB_ID, LF.ITEMS, old.$id);
      removed += 1;
    }
  }
  // Indicators come from the file: replace them.
  for (const old of current.indicators) await adminDatabases.deleteDocument(DB_ID, LF.INDICATORS, old.$id);
  for (const ind of plan.indicators) {
    await adminDatabases.createDocument(DB_ID, LF.INDICATORS, ID.unique(), {
      projectId, itemCode: ind.itemCode, code: ind.code, statement: ind.statement, sortOrder: ind.sortOrder,
    });
  }
  return { ...result, applied: true, saved: { created, updated, unchanged, removed, indicators: plan.indicators.length } };
}

export async function updateItemStatus({ projectId, itemId, status, accountId }) {
  if (!STATUSES.includes(status)) throw new HttpError(400, 'Choose a valid status.', 'VALIDATION_ERROR');
  let item;
  try {
    item = await adminDatabases.getDocument(DB_ID, LF.ITEMS, itemId);
  } catch (error) {
    if (error?.code === 404) throw new HttpError(404, 'Logframe item not found.', 'NOT_FOUND');
    throw error;
  }
  if (item.projectId !== projectId) throw new HttpError(404, 'Logframe item not found.', 'NOT_FOUND');
  const updated = await adminDatabases.updateDocument(DB_ID, LF.ITEMS, itemId, { status, updatedBy: accountId });
  // Keep the project activity in step.
  const activity = (await projectActivities(projectId)).find((a) => a.logframeItemId === itemId);
  if (activity && itemStatusFor(activity.status, status) !== status) {
    await adminDatabases.updateDocument(DB_ID, COLLECTIONS.MILESTONES, activity.$id, { status: activityStatusFor(status), updatedBy: accountId });
  }
  return updated;
}
