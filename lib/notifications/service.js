/**
 * In-app notifications: create them after Finance actions, list a person's
 * own, mark them read. Only the server reads or writes the collection, and a
 * person only ever gets their own (recipientId = their account).
 *
 * Creating a notification never fails the action that caused it: problems are
 * logged and the action goes on (e.g. before the schema is applied).
 */
import { adminDatabases, COLLECTIONS, DB_ID, ID, Query } from '@/lib/appwriteAdmin';
import { listFinanceApprovers } from '@/lib/financeService';
import { NOTIFICATION_COLLECTION_IDS } from './schema.cjs';
import { batchBudgetNotification, financeNotifications } from './financeMessages';

const COL = NOTIFICATION_COLLECTION_IDS.NOTIFICATIONS;
const LIST_LIMIT = 30;

async function projectName(projectId) {
  if (!projectId) return '';
  try {
    const project = await adminDatabases.getDocument(DB_ID, COLLECTIONS.PROJECTS, projectId);
    return project.code || project.name || '';
  } catch {
    return '';
  }
}

async function save(context, list) {
  for (const n of list) {
    await adminDatabases.createDocument(DB_ID, COL, ID.unique(), {
      organizationId: context.organizationId,
      recipientId: n.recipientId,
      kind: n.kind,
      title: n.title.slice(0, 200),
      body: (n.body || '').slice(0, 600),
      link: (n.link || '').slice(0, 300),
      projectId: n.projectId || null,
      recordId: n.recordId || null,
      actorId: context.accountId,
    }, []);
  }
}

/** After a Finance record was created, sent, validated or decided. */
export async function notifyFinance(context, kind, record) {
  try {
    if (!record || !['submitted', 'approved', 'returned', 'rejected'].includes(record.status)) return;
    const approvers = record.status === 'submitted' && !record.assignedReviewerId ? await listFinanceApprovers(context) : [];
    const list = financeNotifications({
      kind,
      record,
      actorId: context.accountId,
      actorName: context.displayName,
      approvers,
      projectName: await projectName(record.projectId),
    });
    await save(context, list);
  } catch (error) {
    console.error('[Notifications] Finance notification not saved:', error?.message || error);
  }
}

/** After a batch of budgets from the logframe was sent to one approver. */
export async function notifyBudgetBatch(context, { projectId, count, assignedReviewerId }) {
  try {
    await save(context, batchBudgetNotification({
      count,
      assignedReviewerId,
      actorId: context.accountId,
      actorName: context.displayName,
      projectId,
      projectName: await projectName(projectId),
    }));
  } catch (error) {
    console.error('[Notifications] Batch notification not saved:', error?.message || error);
  }
}

/** The signed-in person's latest notifications and how many are unread. */
export async function listMyNotifications(context) {
  const mine = [Query.equal('recipientId', context.accountId), Query.equal('organizationId', context.organizationId)];
  try {
    const [latest, unread] = await Promise.all([
      adminDatabases.listDocuments(DB_ID, COL, [...mine, Query.orderDesc('$createdAt'), Query.limit(LIST_LIMIT)]),
      adminDatabases.listDocuments(DB_ID, COL, [...mine, Query.isNull('readAt'), Query.limit(1)]),
    ]);
    return {
      ready: true,
      unread: unread.total,
      items: latest.documents.map((n) => ({
        $id: n.$id, kind: n.kind, title: n.title, body: n.body, link: n.link, createdAt: n.$createdAt, readAt: n.readAt || null,
      })),
    };
  } catch (error) {
    if (error?.code === 404) return { ready: false, unread: 0, items: [] };
    throw error;
  }
}

/** Mark some ({ ids }) or all ({ all: true }) of the person's notifications read. */
export async function markMyNotificationsRead(context, { ids = [], all = false } = {}) {
  const now = new Date().toISOString();
  let targets;
  if (all) {
    const unread = await adminDatabases.listDocuments(DB_ID, COL, [
      Query.equal('recipientId', context.accountId), Query.isNull('readAt'), Query.limit(100),
    ]);
    targets = unread.documents;
  } else {
    const wanted = [...new Set((Array.isArray(ids) ? ids : []).map(String))].slice(0, 100);
    targets = [];
    for (const id of wanted) {
      try {
        targets.push(await adminDatabases.getDocument(DB_ID, COL, id));
      } catch {
        // Gone or not found: nothing to mark.
      }
    }
  }
  // Only ever the caller's own notifications.
  const own = targets.filter((n) => n.recipientId === context.accountId && !n.readAt);
  await Promise.all(own.map((n) => adminDatabases.updateDocument(DB_ID, COL, n.$id, { readAt: now })));
  return { marked: own.length };
}

/** Run a Finance action, then tell the right people about the result. */
export async function withFinanceNotice(context, kind, action) {
  const record = await action;
  await notifyFinance(context, kind, record);
  return record;
}
