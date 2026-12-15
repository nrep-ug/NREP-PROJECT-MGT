'use client';

/**
 * "Create Finance budgets from the logframe": preview which logframe
 * activities get a Finance budget (and why others are skipped), choose to
 * send them for approval or keep them as drafts, then create them in small
 * batches with progress. See lib/logframe/financeSetup.js.
 */
import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Form, Modal, ProgressBar, Spinner, Table } from 'react-bootstrap';
import { authenticatedFetch } from '@/lib/apiClient';
import { formatCurrency } from '@/lib/financeFormat';
import ApproverPicker, { eligibleApprovers } from './ApproverPicker';

async function call(url, options) {
  const response = await authenticatedFetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}

export default function LogframeBudgetSetup({ show, onHide, project, approvers = [], accountId, onDone }) {
  const [plan, setPlan] = useState(null);
  const [error, setError] = useState('');
  const [mode, setMode] = useState('submit');
  const [reviewer, setReviewer] = useState('');
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(null);
  const canChooseApprover = eligibleApprovers(approvers, 'budgetLine', accountId).length > 0;

  useEffect(() => {
    if (!show || !project?.$id) return undefined;
    let live = true;
    call(`/api/finance/budget-lines/from-logframe?projectId=${encodeURIComponent(project.$id)}`)
      .then((data) => { if (live) setPlan(data); })
      .catch((e) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [show, project?.$id]);

  const toCreate = useMemo(() => (plan?.rows || []).filter((r) => r.action === 'create'), [plan]);
  const skipped = useMemo(() => (plan?.rows || []).filter((r) => r.action === 'skip'), [plan]);
  const total = toCreate.reduce((s, r) => s + r.amount, 0);
  const newActivities = toCreate.filter((r) => r.needsActivity).length;
  const busy = progress !== null && !result;

  const run = async () => {
    setError('');
    const submit = mode === 'submit';
    if (submit && canChooseApprover && !reviewer) { setError('Choose who will approve them, or save them as drafts.'); return; }
    const codes = toCreate.map((r) => r.code);
    const done = { created: [], skipped: [], failed: [] };
    setProgress(0);
    try {
      for (let i = 0; i < codes.length; i += plan.batchSize) {
        const batch = await call('/api/finance/budget-lines/from-logframe', {
          method: 'POST',
          body: JSON.stringify({ projectId: project.$id, codes: codes.slice(i, i + plan.batchSize), submit, assignedReviewerId: submit ? reviewer || null : null }),
        });
        done.created.push(...batch.created); done.skipped.push(...batch.skipped); done.failed.push(...batch.failed);
        setProgress(Math.min(codes.length, i + plan.batchSize));
      }
    } catch (e) {
      done.failed.push({ code: '', error: e.message });
    }
    setResult(done);
    onDone?.();
  };

  return (
    <Modal
      show={show}
      onHide={busy ? undefined : onHide}
      // Start clean next time it opens.
      onExited={() => { setPlan(null); setError(''); setResult(null); setProgress(null); setReviewer(''); setMode('submit'); }}
      size="lg"
      centered
      scrollable
      backdrop={busy ? 'static' : true}
    >
      <Modal.Header closeButton={!busy}><Modal.Title as="h2" className="h5">Create Finance budgets from the logframe</Modal.Title></Modal.Header>
      <Modal.Body>
        {error && <Alert variant="danger">{error}</Alert>}
        {!plan && !error && <div className="text-center py-4"><Spinner animation="border" /></div>}
        {plan && !result && (
          <>
            <p>
              <strong>{toCreate.length} activit{toCreate.length === 1 ? 'y' : 'ies'}</strong> will get a Finance budget of their logframe amount
              {toCreate.length > 0 && <> ({formatCurrency(total, plan.currency)} in all)</>}.
              {newActivities > 0 && <> {newActivities} of them are set up as project activities first.</>}
              {' '}Payments recorded against them then show as Actual in the logframe.
            </p>
            {toCreate.length > 0 && (
              <>
                <Form.Group className="mb-3">
                  <Form.Check type="radio" id="lfb-submit" name="lfb-mode" checked={mode === 'submit'} onChange={() => setMode('submit')} label="Send them for approval now" />
                  <Form.Check type="radio" id="lfb-draft" name="lfb-mode" checked={mode === 'draft'} onChange={() => setMode('draft')} label="Save them as drafts to check first" />
                </Form.Group>
                {mode === 'submit' && <ApproverPicker approvers={approvers} kind="budgetLine" value={reviewer} onChange={setReviewer} excludeAccountId={accountId} id="lfb-approver" />}
                <div style={{ maxHeight: 260, overflowY: 'auto' }}>
                  <Table size="sm" className="small mb-3">
                    <thead><tr><th>Code</th><th>Activity</th><th className="text-end">Budget</th></tr></thead>
                    <tbody>{toCreate.map((r) => <tr key={r.code}><td>{r.code}</td><td>{r.title}</td><td className="text-end">{formatCurrency(r.amount, r.currency)}</td></tr>)}</tbody>
                  </Table>
                </div>
              </>
            )}
            {skipped.length > 0 && (
              <details className="small">
                <summary>{skipped.length} skipped, and why</summary>
                <ul className="mt-2 mb-0">{skipped.map((r) => <li key={r.code}><b>{r.code}</b> {r.title}: {r.reason}</li>)}</ul>
              </details>
            )}
            {busy && <ProgressBar className="mt-3" now={(progress / Math.max(1, toCreate.length)) * 100} label={`${progress} of ${toCreate.length}`} />}
          </>
        )}
        {result && (
          <>
            <Alert variant={result.failed.length ? 'warning' : 'success'}>
              Created {result.created.length} Finance budget{result.created.length === 1 ? '' : 's'}{mode === 'submit' ? ', sent for approval' : ' as drafts'}.
              {result.skipped.length > 0 && <> {result.skipped.length} already had one.</>}
            </Alert>
            {result.failed.length > 0 && (
              <Alert variant="danger" className="small">
                Not created:
                <ul className="mb-0">{result.failed.map((f, i) => <li key={`${f.code}-${i}`}>{f.code && <b>{f.code}: </b>}{f.error}</li>)}</ul>
              </Alert>
            )}
          </>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="link" onClick={onHide} disabled={busy}>{result ? 'Close' : 'Cancel'}</Button>
        {plan && !result && toCreate.length > 0 && (
          <Button onClick={run} disabled={busy} style={{ background: '#054653', borderColor: '#054653' }}>
            {busy ? <><Spinner size="sm" animation="border" className="me-1" />Creating…</> : `Create ${toCreate.length} budget${toCreate.length === 1 ? '' : 's'}`}
          </Button>
        )}
      </Modal.Footer>
    </Modal>
  );
}
