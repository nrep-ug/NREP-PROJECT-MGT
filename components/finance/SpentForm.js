'use client';

/**
 * "Spent" on one budget line of the Detailed budget: a short payment form.
 * Saving records the payment against the line, attaches the receipt (or the
 * reason there is none) and sends it for approval; Actual changes once the
 * approver clears it.
 */
import { useState } from 'react';
import { Alert, Button, Form, Spinner } from 'react-bootstrap';
import ApproverPicker, { eligibleApprovers } from './ApproverPicker';
import { formatCurrency, titleCase } from '@/lib/financeFormat';

const CATEGORIES = ['personnel', 'travel', 'supplies', 'equipment', 'services', 'training', 'communications', 'venue', 'other'];
const PAYMENT_METHODS = ['bank_transfer', 'mobile_money', 'cash', 'cheque', 'card', 'other'];

export default function SpentForm({ project, budgetLine, item, staff = [], approvers = [], accountId, submitting, onSubmit, onCancel }) {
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

  const submit = (event) => {
    event.preventDefault();
    if (!(Number(form.amount) > 0)) return setError('Enter the amount spent.');
    if (!form.payee.trim()) return setError('Say who was paid.');
    if (!form.responsibleStaffId) return setError('Choose the staff member responsible.');
    if (!file && !form.missingReason.trim()) return setError('Attach the receipt, or say why there is none yet.');
    if (needsApprover && !form.assignedReviewerId) return setError('Choose who will approve it.');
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
