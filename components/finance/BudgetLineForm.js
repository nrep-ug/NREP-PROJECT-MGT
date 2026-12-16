'use client';

import { useMemo, useState } from 'react';
import { Alert, Button, Form, Spinner } from 'react-bootstrap';
import ApproverPicker from './ApproverPicker';
import { formatCurrency } from '@/lib/financeFormat';

const MAX_SOURCES = 4;
const round = (n) => Math.round(Number(n || 0) * 100) / 100;

function readPlan(raw) {
  if (!raw) return [];
  try {
    let list = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (list && !Array.isArray(list)) list = list.sources;
    return Array.isArray(list) ? list.map((r) => ({ budgetLineId: r.budgetLineId || '', amount: r.amount ?? '' })) : [];
  } catch {
    return [];
  }
}

/**
 * Propose (or correct) an activity budget. budgetLines (the project's budgets
 * with availableBalance) and the project's budgetAmount let it warn when the
 * budget would take the project over its total, and offer the override: fund
 * it from other approved budgets, with a comment. A Budget Approver still
 * approves it; on approval the money moves as recorded reallocations.
 */
export default function BudgetLineForm({ project, activities = [], budgetLines = [], initialValue = null, onSubmit, submitting, onCancel, approvers = [] }) {
  const [form, setForm] = useState({
    activityId: initialValue?.activityId || '',
    originalAmount: initialValue?.originalAmount || '',
    notes: initialValue?.notes || '',
  });
  const [plan, setPlan] = useState(() => readPlan(initialValue?.fundingPlan));
  const [fundingComment, setFundingComment] = useState(() => {
    try { return JSON.parse(initialValue?.fundingPlan || 'null')?.comment || ''; } catch { return ''; }
  });
  const [override, setOverride] = useState(() => readPlan(initialValue?.fundingPlan).length > 0);
  const [error, setError] = useState('');
  const [assignedReviewerId, setAssignedReviewerId] = useState(initialValue?.assignedReviewerId || '');

  const currency = project.budgetCurrency;
  const ceiling = round(project.budgetAmount);
  const editingId = initialValue?.$id || null;
  const approvedOthers = useMemo(
    () => budgetLines.filter((l) => l.status === 'approved' && l.$id !== editingId),
    [budgetLines, editingId],
  );
  const room = round(ceiling - approvedOthers.reduce((s, l) => s + Number(l.originalAmount || 0), 0));
  const asked = round(form.originalAmount);
  const over = ceiling > 0 && asked > 0 ? round(asked - Math.max(room, 0)) : 0;
  const moved = round(plan.reduce((s, r) => s + Number(r.amount || 0), 0));
  const stillShort = round(over - moved);
  const showOverride = override || over > 0;

  const setRow = (i, change) => setPlan(plan.map((r, j) => (j === i ? { ...r, ...change } : r)));

  const submit = (event) => {
    event.preventDefault();
    if (!form.originalAmount || Number(form.originalAmount) <= 0) {
      setError('Enter an original approved budget greater than zero.');
      return;
    }
    const rows = override ? plan.filter((r) => r.budgetLineId || r.amount) : [];
    if (rows.length) {
      if (rows.some((r) => !r.budgetLineId || !(Number(r.amount) > 0))) return setError('Choose a budget and an amount for each row of the override.');
      if (!fundingComment.trim()) return setError('Add a comment saying why this budget is funded from other budgets.');
      if (moved > asked) return setError('The amounts taken from other budgets are more than this budget.');
      for (const r of rows) {
        const source = approvedOthers.find((l) => l.$id === r.budgetLineId);
        if (source && Number(r.amount) > Number(source.availableBalance ?? Infinity)) {
          return setError(`${source.activityCode || source.activityName} has only ${formatCurrency(source.availableBalance, currency)} unspent.`);
        }
      }
    }
    if (over > 0 && stillShort > 0) {
      return setError(`This budget takes the project over its total by ${formatCurrency(stillShort, currency)}. Fund that much from other budgets below, or lower the amount.`);
    }
    setError('');
    onSubmit({
      projectId: project.$id,
      activityId: form.activityId || null,
      originalAmount: form.originalAmount,
      notes: form.notes,
      submit: true,
      assignedReviewerId,
      // Sent only when the override is used or is being cleared.
      ...(rows.length || readPlan(initialValue?.fundingPlan).length
        ? { fundingPlan: rows.map((r) => ({ budgetLineId: r.budgetLineId, amount: Number(r.amount) })), fundingComment: rows.length ? fundingComment.trim() : '' }
        : {}),
    });
  };

  return (
    <Form onSubmit={submit}>
      {error && <Alert variant="danger">{error}</Alert>}
      <Alert variant="info" className="small">
        Original budgets are locked after approval. Future changes are recorded as reallocations, so the audit trail stays intact.
      </Alert>
      <Form.Group className="mb-3">
        <Form.Label>Project</Form.Label>
        <Form.Control value={`${project.code} · ${project.name}`} readOnly />
      </Form.Group>
      <Form.Group className="mb-3">
        <Form.Label>Activity</Form.Label>
        <Form.Select value={form.activityId} onChange={(event) => setForm({ ...form, activityId: event.target.value })}>
          <option value="">General / Contingency</option>
          {activities.map((activity) => (
            <option key={activity.$id} value={activity.$id}>
              {activity.activityCode ? `${activity.activityCode} · ` : ''}{activity.name}
            </option>
          ))}
        </Form.Select>
        <Form.Text>Activities without a code remain valid and are linked by their stable ID.</Form.Text>
      </Form.Group>
      <div className="row g-3 mb-3">
        <div className="col-md-8">
          <Form.Group>
            <Form.Label>Original approved budget *</Form.Label>
            <Form.Control
              type="number"
              min="0.01"
              step="0.01"
              value={form.originalAmount}
              onChange={(event) => setForm({ ...form, originalAmount: event.target.value })}
              required
            />
            {ceiling > 0 && (
              <Form.Text>
                Project total {formatCurrency(ceiling, currency)}; {formatCurrency(Math.max(room, 0), currency)} not yet given to an approved budget.
              </Form.Text>
            )}
          </Form.Group>
        </div>
        <div className="col-md-4">
          <Form.Group>
            <Form.Label>Currency</Form.Label>
            <Form.Control value={currency} readOnly />
          </Form.Group>
        </div>
      </div>

      {over > 0 && !override && (
        <Alert variant="warning" className="small d-flex flex-wrap align-items-center justify-content-between gap-2">
          <span>This takes the project over its total budget by <b>{formatCurrency(over, currency)}</b>, so it cannot be approved as it is.</span>
          {approvedOthers.length > 0 && (
            <Button size="sm" variant="outline-dark" onClick={() => { setOverride(true); if (!plan.length) setPlan([{ budgetLineId: '', amount: over }]); }}>
              <i className="bi bi-shuffle me-1" aria-hidden="true" />Override: fund it from other budgets
            </Button>
          )}
        </Alert>
      )}

      {showOverride && override && (
        <fieldset className="border rounded p-3 mb-3">
          <legend className="fs-6 fw-semibold float-none w-auto px-1 mb-1">Override: fund it from other budgets</legend>
          <p className="small text-muted mb-2">
            Take money from approved budgets that have not spent it. When this budget is approved, the money moves here as recorded
            reallocations: the project total stays {ceiling > 0 ? formatCurrency(ceiling, currency) : 'the same'} and no budget goes below zero.
          </p>
          {plan.map((row, i) => {
            const source = approvedOthers.find((l) => l.$id === row.budgetLineId);
            return (
              <div className="row g-2 mb-2 align-items-end" key={i}>
                <Form.Group className="col-md-7" controlId={`fund-from-${i}`}>
                  <Form.Label className="small mb-1">From budget</Form.Label>
                  <Form.Select size="sm" value={row.budgetLineId} onChange={(e) => setRow(i, { budgetLineId: e.target.value })}>
                    <option value="">Choose…</option>
                    {approvedOthers.map((l) => (
                      <option key={l.$id} value={l.$id} disabled={plan.some((r, j) => j !== i && r.budgetLineId === l.$id)}>
                        {l.activityCode ? `${l.activityCode} · ` : ''}{l.activityName} — {formatCurrency(l.availableBalance ?? 0, l.currency)} unspent
                      </option>
                    ))}
                  </Form.Select>
                </Form.Group>
                <Form.Group className="col-md-4" controlId={`fund-amount-${i}`}>
                  <Form.Label className="small mb-1">Amount ({currency})</Form.Label>
                  <Form.Control size="sm" type="number" min="0.01" step="0.01" max={source?.availableBalance ?? undefined} value={row.amount} onChange={(e) => setRow(i, { amount: e.target.value })} />
                </Form.Group>
                <div className="col-md-1">
                  <Button size="sm" variant="link" className="text-danger p-0" aria-label="Remove this row" onClick={() => setPlan(plan.filter((_, j) => j !== i))}>
                    <i className="bi bi-x-lg" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            );
          })}
          {plan.length < MAX_SOURCES && (
            <Button size="sm" variant="outline-secondary" className="mb-2" onClick={() => setPlan([...plan, { budgetLineId: '', amount: '' }])}>
              <i className="bi bi-plus-lg me-1" aria-hidden="true" />Another budget
            </Button>
          )}
          <div className={`small mb-2 ${over > 0 && stillShort > 0 ? 'text-danger' : 'text-muted'}`}>
            Moving {formatCurrency(moved, currency)}{over > 0 ? ` of the ${formatCurrency(over, currency)} needed` : ''}.
            {over > 0 && stillShort > 0 ? ` Still ${formatCurrency(stillShort, currency)} short.` : ''}
          </div>
          <Form.Group controlId="funding-comment">
            <Form.Label className="small fw-semibold mb-1">Why is this funded from other budgets? *</Form.Label>
            <Form.Control as="textarea" rows={2} maxLength={300} value={fundingComment} onChange={(e) => setFundingComment(e.target.value)} placeholder="e.g. Stakeholder meetings brought forward; Technical Training under-spent" />
          </Form.Group>
          <Button size="sm" variant="link" className="p-0 mt-2" onClick={() => { setOverride(false); setPlan([]); setFundingComment(''); }}>
            Remove the override
          </Button>
        </fieldset>
      )}

      <Form.Group className="mb-4">
        <Form.Label>Budget note</Form.Label>
        <Form.Control
          as="textarea"
          rows={3}
          maxLength={1000}
          value={form.notes}
          onChange={(event) => setForm({ ...form, notes: event.target.value })}
          placeholder="Approval reference, funding restriction, or context"
        />
      </Form.Group>
      <ApproverPicker approvers={approvers} kind="budgetLine" value={assignedReviewerId} onChange={setAssignedReviewerId} />
      <div className="d-flex justify-content-end gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={submitting}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={submitting}>
          {submitting ? <Spinner size="sm" animation="border" /> : 'Submit budget for review'}
        </Button>
      </div>
    </Form>
  );
}
