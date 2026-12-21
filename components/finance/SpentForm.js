'use client';

/**
 * "Spent" on one budget line of the Detailed budget: a short payment form.
 * Saving records the payment against the line, attaches the receipt (or the
 * reason there is none) and sends it for approval; Actual changes once the
 * approver clears it.
 */
import { useMemo, useState } from 'react';
import { Alert, Button, Form, Spinner } from 'react-bootstrap';
import ApproverPicker, { eligibleApprovers } from './ApproverPicker';
import { formatCurrency, titleCase } from '@/lib/financeFormat';
import { paymentShortfall } from '@/lib/budgetFunding';

const CATEGORIES = ['personnel', 'travel', 'supplies', 'equipment', 'services', 'training', 'communications', 'venue', 'other'];
const PAYMENT_METHODS = ['bank_transfer', 'mobile_money', 'cash', 'cheque', 'card', 'other'];

export default function SpentForm({ project, budgetLine, budgetLines = [], item, staff = [], approvers = [], accountId, submitting, onSubmit, onCancel }) {
  const [form, setForm] = useState({
    amount: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    payee: '',
    paymentMethod: 'bank_transfer',
    category: 'other',
    responsibleStaffId: staff.some((p) => p.accountId === accountId) ? accountId : '',
    referenceNumber: '',
    missingReason: '',
    assignedReviewerId: '',
  });
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const needsApprover = eligibleApprovers(approvers, 'expenditure', accountId).length > 0;

  // Override: a payment over what this line (or its activity budget) has left
  // needs a reason, and when the activity budget itself is short, money moved
  // in from other approved budgets. The approver clears it with the payment.
  const currency = budgetLine.currency;
  const asked = Number(form.amount) || 0;
  const itemLeft = Number(item.total) > 0 ? Math.round((Number(item.total) - Number(item.actual || 0)) * 100) / 100 : null;
  const lineLeft = Number(budgetLine.actualAvailableBalance ?? budgetLine.availableBalance ?? 0);
  const overItem = itemLeft != null && asked > itemLeft ? Math.round((asked - Math.max(itemLeft, 0)) * 100) / 100 : 0;
  const short = asked > 0 ? paymentShortfall(asked, lineLeft) : 0;
  const needsOverride = overItem > 0 || short > 0;
  const sources = useMemo(
    () => budgetLines.filter((l) => l.status === 'approved' && l.$id !== budgetLine.$id && Number(l.availableBalance) > 0),
    [budgetLines, budgetLine.$id],
  );
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [rows, setRows] = useState([{ budgetLineId: '', amount: '' }]);
  const [overrideComment, setOverrideComment] = useState('');
  const setRow = (i, patch) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const moved = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);

  const submit = (event) => {
    event.preventDefault();
    if (!(Number(form.amount) > 0)) return setError('Enter the amount spent.');
    if (!form.payee.trim()) return setError('Say who was paid.');
    if (!form.responsibleStaffId) return setError('Choose the staff member responsible.');
    if (!file && !form.missingReason.trim()) return setError('Attach the receipt, or say why there is none yet.');
    if (needsApprover && !form.assignedReviewerId) return setError('Choose who will approve it.');
    let override = null;
    if (needsOverride) {
      if (!overrideOpen) return setError('This is more than the budget has left. Use the override below, or lower the amount.');
      if (!overrideComment.trim()) return setError('Say why this payment goes over its budget.');
      let plan = [];
      if (short > 0) {
        plan = rows.filter((r) => r.budgetLineId && Number(r.amount) > 0).map((r) => ({ budgetLineId: r.budgetLineId, amount: Number(r.amount) }));
        for (const r of plan) {
          const source = sources.find((l) => l.$id === r.budgetLineId);
          if (source && r.amount > Number(source.availableBalance)) return setError(`${source.activityCode || source.activityName} has only ${formatCurrency(source.availableBalance, currency)} unspent.`);
        }
        const total = plan.reduce((s, r) => s + r.amount, 0);
        if (total + 0.005 < short) return setError(`Move at least ${formatCurrency(short, currency)} in from other budgets (${formatCurrency(total, currency)} so far).`);
      }
      override = { fundingPlan: plan, comment: overrideComment.trim() };
    }
    setError('');
    onSubmit({
      expense: {
        projectId: project.$id,
        budgetLineId: budgetLine.$id,
        budgetItem: item.key,
        amount: form.amount,
        expenseDate: new Date(`${form.expenseDate}T12:00:00.000Z`).toISOString(),
        category: form.category,
        description: item.detail,
        payee: form.payee.trim(),
        responsibleStaffId: form.responsibleStaffId,
        paymentMethod: form.paymentMethod,
        referenceNumber: form.referenceNumber.trim(),
      },
      file,
      missingReason: form.missingReason.trim(),
      assignedReviewerId: form.assignedReviewerId,
      override,
    });
  };

  return (
    <Form onSubmit={submit}>
      <p className="small text-muted mb-3">
        <b>{item.detail}</b>: budget {formatCurrency(item.total, budgetLine.currency)}, approved so far {formatCurrency(item.actual || 0, budgetLine.currency)}.
        It is sent for approval; Actual changes once it is approved.
      </p>
      {error && <Alert variant="danger">{error}</Alert>}
      <div className="row g-3">
        <Form.Group className="col-sm-6" controlId="spent-amount">
          <Form.Label className="fw-semibold">Amount spent ({budgetLine.currency}) *</Form.Label>
          <Form.Control type="number" min="0.01" step="0.01" value={form.amount} onChange={set('amount')} autoFocus />
        </Form.Group>
        <Form.Group className="col-sm-6" controlId="spent-date">
          <Form.Label className="fw-semibold">Date *</Form.Label>
          <Form.Control type="date" value={form.expenseDate} onChange={set('expenseDate')} />
        </Form.Group>
        <Form.Group className="col-sm-6" controlId="spent-payee">
          <Form.Label className="fw-semibold">Paid to *</Form.Label>
          <Form.Control value={form.payee} onChange={set('payee')} maxLength={190} placeholder="Person or company" />
        </Form.Group>
        <Form.Group className="col-sm-6" controlId="spent-method">
          <Form.Label className="fw-semibold">Paid by</Form.Label>
          <Form.Select value={form.paymentMethod} onChange={set('paymentMethod')}>
            {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{titleCase(m)}</option>)}
          </Form.Select>
        </Form.Group>
        <Form.Group className="col-sm-6" controlId="spent-category">
          <Form.Label className="fw-semibold">Type of cost</Form.Label>
          <Form.Select value={form.category} onChange={set('category')}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}
          </Form.Select>
        </Form.Group>
        <Form.Group className="col-sm-6" controlId="spent-staff">
          <Form.Label className="fw-semibold">Responsible staff *</Form.Label>
          <Form.Select value={form.responsibleStaffId} onChange={set('responsibleStaffId')}>
            <option value="">Choose…</option>
            {staff.map((p) => <option key={p.accountId} value={p.accountId}>{p.name}</option>)}
          </Form.Select>
        </Form.Group>
        <Form.Group className="col-sm-6" controlId="spent-ref">
          <Form.Label className="fw-semibold">Reference no.</Form.Label>
          <Form.Control value={form.referenceNumber} onChange={set('referenceNumber')} maxLength={120} placeholder="Voucher, receipt or transaction no." />
        </Form.Group>
        <Form.Group className="col-sm-6" controlId="spent-file">
          <Form.Label className="fw-semibold">Receipt</Form.Label>
          <Form.Control type="file" accept=".pdf,image/*,.doc,.docx,.xls,.xlsx,.csv" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </Form.Group>
        {!file && (
          <Form.Group className="col-12" controlId="spent-reason">
            <Form.Label className="fw-semibold">No receipt? Say why *</Form.Label>
            <Form.Control value={form.missingReason} onChange={set('missingReason')} maxLength={120} placeholder="e.g. Receipt with the field team, to follow" />
          </Form.Group>
        )}
        {needsOverride && (
          <div className="col-12">
            <Alert variant="warning" className="mb-2 d-flex flex-wrap align-items-center justify-content-between gap-2">
              <span>
                {short > 0
                  ? <>This is <b>{formatCurrency(short, currency)}</b> more than {budgetLine.activityCode || 'this activity'} has left ({formatCurrency(Math.max(lineLeft, 0), currency)}), so it cannot be approved as it is.</>
                  : <>This is <b>{formatCurrency(overItem, currency)}</b> over this line&apos;s budget. The activity budget still has {formatCurrency(lineLeft, currency)} unspent to cover it.</>}
              </span>
              {!overrideOpen && (
                <Button size="sm" variant="outline-dark" onClick={() => setOverrideOpen(true)}>
                  <i className="bi bi-shuffle me-1" aria-hidden="true" />Override
                </Button>
              )}
            </Alert>
            {overrideOpen && (
              <fieldset className="border rounded p-3" style={{ borderColor: '#14B8A6' }}>
                <legend className="fs-6 fw-semibold float-none w-auto px-1 mb-1">Override</legend>
                {short > 0 && (
                  <>
                    <p className="small text-muted mb-2">
                      Move unspent money in from other approved budgets. The moves are approved with this payment and recorded as budget reallocations, so no budget goes below zero.
                    </p>
                    {sources.length === 0 && <Alert variant="light" className="border small">No other approved budget has unspent money. Lower the amount instead.</Alert>}
                    {sources.length > 0 && rows.map((row, i) => (
                      <div className="row g-2 mb-2" key={i}>
                        <div className="col-sm-7">
                          <Form.Select size="sm" aria-label="Take money from" value={row.budgetLineId} onChange={(e) => setRow(i, { budgetLineId: e.target.value })}>
                            <option value="">Take money from…</option>
                            {sources.map((l) => (
                              <option key={l.$id} value={l.$id}>{l.activityCode ? `${l.activityCode} · ` : ''}{l.activityName} — {formatCurrency(l.availableBalance, l.currency)} unspent</option>
                            ))}
                          </Form.Select>
                        </div>
                        <div className="col-sm-4">
                          <Form.Control size="sm" type="number" min="0.01" step="0.01" aria-label="Amount to move" placeholder="Amount" value={row.amount} onChange={(e) => setRow(i, { amount: e.target.value })} />
                        </div>
                        <div className="col-sm-1 d-flex align-items-center">
                          {rows.length > 1 && <Button size="sm" variant="link" className="p-0 text-danger" aria-label="Remove this row" onClick={() => setRows(rows.filter((_, j) => j !== i))}><i className="bi bi-x-lg" aria-hidden="true" /></Button>}
                        </div>
                      </div>
                    ))}
                    {sources.length > 0 && (
                      <div className="d-flex justify-content-between align-items-center small mb-2">
                        {rows.length < 4 ? <Button size="sm" variant="link" className="p-0" onClick={() => setRows([...rows, { budgetLineId: '', amount: '' }])}>+ Another budget</Button> : <span />}
                        <span className={moved + 0.005 < short ? 'text-danger' : 'text-success'}>Moving {formatCurrency(moved, currency)} of {formatCurrency(short, currency)} needed</span>
                      </div>
                    )}
                  </>
                )}
                <Form.Group controlId="spent-override-comment">
                  <Form.Label className="small fw-semibold">Why does it go over? *</Form.Label>
                  <Form.Control as="textarea" rows={2} maxLength={300} value={overrideComment} onChange={(e) => setOverrideComment(e.target.value)} placeholder="Shown to the approver and kept with the payment" />
                </Form.Group>
                <Button size="sm" variant="link" className="p-0 mt-2" onClick={() => { setOverrideOpen(false); setRows([{ budgetLineId: '', amount: '' }]); setOverrideComment(''); }}>Remove the override</Button>
              </fieldset>
            )}
          </div>
        )}
        <div className="col-12">
          <ApproverPicker approvers={approvers} kind="expenditure" value={form.assignedReviewerId} excludeAccountId={accountId} id="spent-approver" onChange={(v) => setForm({ ...form, assignedReviewerId: v })} />
        </div>
      </div>
      <div className="d-flex justify-content-end gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={submitting}>Cancel</Button>
        <Button type="submit" disabled={submitting}>
          {submitting && <Spinner size="sm" className="me-1" />}Send for approval
        </Button>
      </div>
    </Form>
  );
}
