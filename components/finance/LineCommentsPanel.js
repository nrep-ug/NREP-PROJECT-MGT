'use client';

/**
 * The Detailed budget's comments (and line statuses) for the activity being
 * approved, so the approver reads them before deciding. With budgetItem, only
 * the budget line a payment named. Renders nothing when there are none.
 */
import { useMemo } from 'react';
import StatusPin from '@/components/logframe/StatusPin';
import { useLogframe } from '@/hooks/useLogframe';
import { budgetItemKey, parseBudgetLines } from '@/lib/logframe/logframeDomain';
import { formatFinanceDate } from '@/lib/financeFormat';

export default function LineCommentsPanel({ projectId, activityId, budgetItem = null }) {
  const logframe = useLogframe(activityId ? projectId : null);
  const rows = useMemo(() => {
    const item = (logframe.data?.items || []).find((i) => i.level === 'activity' && i.activityId === activityId);
    if (!item?.lineNotes) return [];
    return parseBudgetLines(item)
      .map((l) => ({ detail: l.detail, key: budgetItemKey(l.detail), note: item.lineNotes[budgetItemKey(l.detail)] }))
      .filter((r) => r.note && (r.note.comment || r.note.status) && (!budgetItem || r.key === budgetItem));
  }, [logframe.data, activityId, budgetItem]);

  if (!rows.length) return null;
  return (
    <div className="border rounded p-3 mb-3 bg-light">
      <div className="fw-semibold mb-2"><i className="bi bi-chat-left-text me-1" aria-hidden="true" />Comments from the Detailed budget</div>
      <ul className="list-unstyled mb-0 small">
        {rows.map((r) => (
          <li key={r.key} className="mb-2">
            <div className="d-flex align-items-center gap-2">
              <b>{r.detail}</b>
              {r.note.status && <StatusPin status={r.note.status} withLabel />}
            </div>
            {r.note.comment && <div style={{ whiteSpace: 'pre-wrap' }}>{r.note.comment}</div>}
            {r.note.comment && r.note.updatedByName && (
              <div className="text-muted">{r.note.updatedByName}{r.note.updatedAt ? `, ${formatFinanceDate(r.note.updatedAt)}` : ''}</div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
