/**
 * Who hears about a Finance record, and what they read, in the app's
 * notification bell. Pure; tested in tests/financeNotifications.test.cjs.
 *
 * Messages stay short and carry no amounts: the record itself is only shown
 * after sign-in, to people allowed to see it.
 *
 * - Sent for approval → the approver it was sent to, or else everyone who
 *   may clear that kind of record (budgets: Budget Approvers; the rest:
 *   Finance Reviewers).
 * - A budget validated by Finance with no named approver → Budget Approvers.
 * - Approved, returned or rejected → the person who prepared it.
 * Nobody is told about their own action.
 */

const KINDS = {
  budgetLine: { noun: 'budget', queue: '/finance/approvals', mine: (r) => `/finance/budgets?projectId=${encodeURIComponent(r.projectId)}` },
  expenditure: { noun: 'payment', queue: '/finance/review-queue', mine: (r) => `/finance/expenses?projectId=${encodeURIComponent(r.projectId)}&open=${encodeURIComponent(r.$id)}` },
  reallocation: { noun: 'budget change', queue: '/finance/review-queue', mine: (r) => `/finance/reallocations?projectId=${encodeURIComponent(r.projectId)}` },
  adjustment: { noun: 'adjustment', queue: '/finance/review-queue', mine: () => '/finance/needs-attention' },
};

const DECIDED = { approved: 'approved', returned: 'returned for correction', rejected: 'rejected' };

function subject(kind, r) {
  if (kind === 'reallocation') {
    return [r.fromActivityCode, r.toActivityCode].every(Boolean) ? `${r.fromActivityCode} → ${r.toActivityCode}` : (r.toActivityName || 'an activity');
  }
  return [r.activityCode, r.activityName].filter(Boolean).join(' ') || 'an activity';
}

function withOpen(path, id) {
  return `${path}${path.includes('?') ? '&' : '?'}open=${encodeURIComponent(id)}`;
}

/**
 * The notifications to create after a Finance action.
 * kind: budgetLine | expenditure | reallocation | adjustment
 * record: the record as saved; actorId/actorName: who acted;
 * approvers: [{ accountId, canReviewRecords, canApproveBudgets }];
 * projectName: for the message.
 * Returns [{ recipientId, kind, title, body, link, projectId, recordId }].
 */
function financeNotifications({ kind, record, actorId, actorName = 'Someone', approvers = [], projectName = '' }) {
  const meta = KINDS[kind];
  if (!meta || !record) return [];
  const what = `${meta.noun} for ${subject(kind, record)}`;
  const where = projectName ? ` (${projectName})` : '';
  const base = { kind: `finance.${kind}`, projectId: record.projectId || null, recordId: record.$id };
  const canClear = (p) => (kind === 'budgetLine' ? p.canApproveBudgets : p.canReviewRecords);
  const notMe = (id) => id && id !== actorId;

  if (record.status === 'submitted') {
    const validated = kind === 'budgetLine' && record.validationStatus === 'validated';
    // A budget sent to a named approver is cleared by them in one step; one
    // sent to nobody is first validated by Finance, then any Budget Approver.
    const recipients = record.assignedReviewerId
      ? [record.assignedReviewerId]
      : approvers.filter(canClear).map((p) => p.accountId);
    return [...new Set(recipients)].filter((id) => notMe(id) && id !== record.createdBy).map((recipientId) => ({
      ...base,
      recipientId,
      title: validated ? `A ${meta.noun} is ready for your approval` : `A ${meta.noun} is waiting for your approval`,
      body: `${validated ? `${actorName} checked the` : `${actorName} sent you a`} ${what}${where}.`,
      link: withOpen(meta.queue, record.$id),
    }));
  }

  const decision = DECIDED[record.status];
  if (decision && notMe(record.createdBy)) {
    return [{
      ...base,
      recipientId: record.createdBy,
      title: `Your ${meta.noun} was ${decision}`,
      body: `${actorName} ${decision === 'approved' ? 'approved' : decision === 'rejected' ? 'rejected' : 'returned'} your ${what}${where}.${record.reviewerComment ? ` Comment: ${String(record.reviewerComment).slice(0, 200)}` : ''}`,
      link: meta.mine(record),
    }];
  }
  return [];
}

/** One message for a batch of budgets sent to approval at once. */
function batchBudgetNotification({ count, assignedReviewerId, actorId, actorName = 'Someone', projectId, projectName = '' }) {
  if (!count || !assignedReviewerId || assignedReviewerId === actorId) return [];
  return [{
    kind: 'finance.budgetLine',
    recipientId: assignedReviewerId,
    projectId: projectId || null,
    recordId: null,
    title: `${count} budget${count === 1 ? ' is' : 's are'} waiting for your approval`,
    body: `${actorName} sent you ${count} activity budget${count === 1 ? '' : 's'} from the logframe${projectName ? ` (${projectName})` : ''}.`,
    link: '/finance/approvals',
  }];
}

module.exports = { financeNotifications, batchBudgetNotification, FINANCE_NOTIFICATION_KINDS: Object.keys(KINDS) };
