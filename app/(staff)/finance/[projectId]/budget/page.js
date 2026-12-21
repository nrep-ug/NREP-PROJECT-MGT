'use client';

/**
 * Finance › project › Detailed budget: the donor budget from the logframe,
 * line by line, with Actual (approved payments) and Variance. Finance works
 * from here: enter what was spent on a budget line (sent for approval), set
 * a status and a comment on each line, set up or correct a budget, or move
 * money between activities. Money changes go through Finance approval.
 */
import { Suspense, use, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Alert, Badge, Button, Form, Modal, Spinner } from 'react-bootstrap';
import AppLayout from '@/components/AppLayout';
import BudgetLineForm from '@/components/finance/BudgetLineForm';
import ExpenditureForm from '@/components/finance/ExpenditureForm';
import FinanceWorkspace from '@/components/finance/FinanceWorkspace';
import LogframeBudgetSetup from '@/components/finance/LogframeBudgetSetup';
import ReallocationForm from '@/components/finance/ReallocationForm';
import SpentForm from '@/components/finance/SpentForm';
import StatusPin, { statusColor } from '@/components/logframe/StatusPin';
import { BudgetSheet } from '@/components/logframe/LogframeSheets';
import sheetStyles from '@/components/logframe/LogframeSheets.module.css';
import DownloadExcelButton, { excelFileName } from '@/components/ui/DownloadExcelButton';
import EmptyState from '@/components/ui/EmptyState';
import SectionCard from '@/components/ui/SectionCard';
import Toast, { useToast } from '@/components/Toast';
import { useFinanceBudget, useFinanceBudgetSave, useRecordSpent } from '@/hooks/useFinanceBudget';
import { useFinanceContext } from '@/hooks/useFinanceContext';
import { useLineNoteSave, useLogframe, useLogframeStatus } from '@/hooks/useLogframe';
import { detailedBudgetSheet } from '@/lib/logframe/exportRows';
import { financeLinesByItem } from '@/lib/logframe/financeLines';
import { formatCurrency, formatFinanceDate } from '@/lib/financeFormat';
import { STATUSES, STATUS_LABELS } from '@/lib/logframe/logframeDomain';

const WAITING = { submitted: 'Waiting for approval', validated: 'Waiting for approval', draft: 'Draft budget', returned: 'Returned for correction' };

function DetailedBudgetContent({ params }) {
  const { projectId } = use(params);
  const router = useRouter();
  const { user, finance, loading: contextLoading, error: contextError } = useFinanceContext();
  const { toast, showToast, hideToast } = useToast();
  const logframe = useLogframe(projectId);
  const budget = useFinanceBudget(finance ? projectId : null);
  const save = useFinanceBudgetSave(projectId);
  const spent = useRecordSpent(projectId);
  const saveNote = useLineNoteSave(projectId);
  const setStatus = useLogframeStatus(projectId);
  // { kind: 'payment' | 'spent' | 'budget' | 'move' | 'comment', node, line, item }
  const [form, setForm] = useState(null);
  const [comment, setComment] = useState('');
  const [savingKey, setSavingKey] = useState(null);
  const [showSetup, setShowSetup] = useState(false);

  const project = finance?.projects?.find((p) => p.$id === projectId);
  const items = useMemo(() => logframe.data?.items || [], [logframe.data]);
  const tree = logframe.data?.summary?.tree || [];
  const linked = useMemo(
    () => financeLinesByItem({ items, activities: budget.data?.activities || [], budgetLines: budget.data?.lines || [] }),
    [items, budget.data],
  );

  if (contextLoading) return <AppLayout user={user}><div className="text-center py-5"><Spinner animation="border" /></div></AppLayout>;
  if (contextError || !finance) return <AppLayout user={user}><Alert variant="danger" className="mt-4">{contextError || 'You do not have Finance access.'}</Alert></AppLayout>;

  const me = finance.actor.accountId;
  const canPay = finance.actor.canEditExpenses;
  const canBudget = finance.actor.canEdit || project?.canProposeBudget;
  const canMove = finance.actor.canEdit || project?.canRequestReallocation;
  const lines = budget.data?.lines || [];

  const close = () => setForm(null);
  const submit = async (request, message, after) => {
    try {
      const data = await save.mutateAsync(request);
      showToast(message, 'success');
      close();
      after?.(data);
    } catch (e) {
      showToast(e.message, 'danger');
    }
  };

  const actionsFor = (node) => {
    const { activity, line } = linked[node.$id] || {};
    if (!line) {
      if (!canBudget || !node.budgetAmount) return <span className="small text-muted">{node.budgetAmount ? 'No Finance budget yet' : ''}</span>;
      return (
        <Button size="sm" variant="outline-secondary" onClick={() => (activity ? setForm({ kind: 'budget', node, activity }) : setShowSetup(true))}>
          <i className="bi bi-plus-lg me-1" aria-hidden="true" />Add budget
        </Button>
      );
    }
    if (line.status !== 'approved') {
      const mine = line.createdBy === me && ['draft', 'returned'].includes(line.status);
      return (
        <div className="d-grid gap-1">
          <Badge bg="light" text="dark" className="text-wrap">{WAITING[line.status] || line.status}</Badge>
          {mine && <Button size="sm" variant="outline-secondary" onClick={() => setForm({ kind: 'budget', node, activity, line })}><i className="bi bi-pencil me-1" aria-hidden="true" />Edit budget</Button>}
        </div>
      );
    }
    return (
      <div className="d-grid gap-1">
        <span className="small text-muted">{formatCurrency(line.availableBalance, line.currency)} available</span>
        {canPay && <Button size="sm" onClick={() => setForm({ kind: 'payment', node, line })}><i className="bi bi-receipt me-1" aria-hidden="true" />Record payment</Button>}
        {canMove && <Button size="sm" variant="outline-secondary" onClick={() => setForm({ kind: 'move', node, line })}><i className="bi bi-arrow-left-right me-1" aria-hidden="true" />Change budget</Button>}
      </div>
    );
  };

  // "Spent" in each budget line's Actual cell: what was spent on it, sent for
  // approval. Before the activity's budget is approved it shows a lock; a
  // click says why and offers the next step (add or send the budget).
  const lineAction = canPay ? (node, l) => {
    const { activity, line } = linked[node.$id] || {};
    if (!l.key) return null;
    if (line?.status !== 'approved') {
      return (
        <Button size="sm" variant="outline-secondary" className={sheetStyles.lineButton} title="Locked until this activity's budget is approved. Click to see what to do." onClick={() => setForm({ kind: 'locked', node, line, activity, item: l })}>
          <i className="bi bi-lock me-1" aria-hidden="true" />Spent
        </Button>
      );
    }
    return (
      <Button size="sm" variant="outline-primary" className={sheetStyles.lineButton} title={`Enter what was spent on: ${l.detail}`} onClick={() => setForm({ kind: 'spent', node, line, item: l })}>
        <i className="bi bi-plus" aria-hidden="true" />Spent
      </Button>
    );
  } : null;

  const notesReady = Boolean(logframe.data?.lineNotesReady);
  const canNote = Boolean(logframe.data?.canEditStatus) && notesReady;
  const noteOf = (node, l) => node.lineNotes?.[l.key] || null;
  const writeNote = async (node, l, change) => {
    const note = noteOf(node, l);
    setSavingKey(`${node.$id}:${l.key}`);
    try {
      await saveNote.mutateAsync({ itemId: node.$id, key: l.key, status: note?.status || null, comment: note?.comment || '', ...change });
      return true;
    } catch (e) {
      showToast(e.message, 'danger');
      return false;
    } finally {
      setSavingKey(null);
    }
  };

  // Each budget line has its own status; until one is set it follows the activity.
  const lineStatus = (node, l) => {
    const status = noteOf(node, l)?.status || node.status;
    if (!canNote) return <StatusPin status={status} withLabel />;
    return (
      <div className={sheetStyles.statusEdit}>
        <StatusPin status={status} />
        <Form.Select
          size="sm"
          className={sheetStyles.statusSelect}
          style={{ borderLeftColor: statusColor(status) }}
          aria-label={`Status of ${l.detail}, activity ${node.code}`}
          value={status}
          disabled={savingKey === `${node.$id}:${l.key}`}
          onChange={(e) => writeNote(node, l, { status: e.target.value })}
        >
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </Form.Select>
      </div>
    );
  };

  const lineComment = (node, l) => {
    if (!notesReady) return <span className="small text-muted">Comments open once the server setup step is done.</span>;
    const note = noteOf(node, l);
    return (
      <div className="small">
        {note?.comment && <div className="text-break" style={{ whiteSpace: 'pre-wrap' }}>{note.comment}</div>}
        {note?.comment && note.updatedByName && <div className="text-muted">{note.updatedByName}{note.updatedAt ? `, ${formatFinanceDate(note.updatedAt)}` : ''}</div>}
        {canNote && (
          <Button size="sm" variant="link" className="p-0" onClick={() => { setComment(note?.comment || ''); setForm({ kind: 'comment', node, item: l }); }}>
            <i className={`bi ${note?.comment ? 'bi-pencil' : 'bi-chat-left-text'} me-1`} aria-hidden="true" />{note?.comment ? 'Edit' : 'Add comment'}
          </Button>
        )}
      </div>
    );
  };

  const loading = logframe.isLoading || budget.isLoading;
  const loadError = logframe.error || budget.error;
  const t = logframe.data?.summary?.totals;

  return (
    <FinanceWorkspace
      user={user}
      finance={finance}
      project={project}
      title="Detailed budget"
      description={project ? `${project.code || ''} ${project.name}`.trim() : undefined}
      actions={(
        <>
          {tree.length > 0 && t && (
            <DownloadExcelButton fileName={excelFileName(project?.name, 'detailed-budget')} getSheets={() => [detailedBudgetSheet({ tree })]} />
          )}
          <Link href={`/projects/${projectId}?tab=logframe`} className="btn btn-secondary"><i className="bi bi-diagram-3 me-1" aria-hidden="true" />Logframe</Link>
        </>
      )}
    >
      <Toast toast={toast} onClose={hideToast} />
      {loadError && <Alert variant="danger">{loadError.message}</Alert>}
      {loading ? <div className="text-center py-5"><Spinner animation="border" /></div> : !logframe.data?.canViewBudget ? (
        <Alert variant="warning">Only Finance, administrators and the project&apos;s heads can see this budget.</Alert>
      ) : items.length === 0 ? (
        <SectionCard><EmptyState icon="bi-diagram-3" title="No logframe yet" text="Import the donor logframe in the project's Logframe tab. Its budget appears here, line by line." /></SectionCard>
      ) : (
        <SectionCard
          title="Budget, actual and variance"
          description="Each output adds up its activities and each outcome its outputs. Actual fills itself from approved payments; a payment recorded with Pay counts against that budget line."
          flush
        >
          <div className="p-3 pb-0 small text-muted">
            <i className="bi bi-info-circle me-1" aria-hidden="true" />
            Payments and budget changes are sent for approval first; Actual and Variance change once they are approved.
            {canBudget && <> Activities without a Finance budget: <Button variant="link" size="sm" className="p-0 align-baseline" onClick={() => setShowSetup(true)}>set them up from the logframe</Button>.</>}
            {canPay && <> <b>Actual is entered with Spent</b>, in each budget line&apos;s Actual cell. It stays locked (<i className="bi bi-lock" aria-hidden="true" />) until the activity&apos;s Finance budget is approved; after that, each amount entered is sent for approval and then shows in Actual.</>}
            {!canBudget && !canPay && <> Entering budgets and spending is for Finance Officers, administrators and the project&apos;s heads.</>}
          </div>
          {!notesReady && (
            <Alert variant="info" className="mx-3 mt-3 mb-0 small">A status and comments for each budget line need one more server step: <code>npm run schema:logframe -- --apply</code>. Until then each line shows its activity&apos;s status.</Alert>
          )}
          <div className="p-3">
            <BudgetSheet
              tree={tree}
              totals={t}
              outside={logframe.data.spendOutsideLogframe}
              actionsFor={actionsFor}
              lineAction={lineAction}
              lineStatus={lineStatus}
              lineComment={lineComment}
              canEditStatus={logframe.data.canEditStatus}
              savingId={setStatus.isPending ? setStatus.variables?.itemId : null}
              onStatus={(node, status) => setStatus.mutate({ itemId: node.$id, status }, { onError: (e) => showToast(e.message, 'danger') })}
            />
          </div>
        </SectionCard>
      )}

      {project && canBudget && (
        <LogframeBudgetSetup show={showSetup} onHide={() => setShowSetup(false)} project={project} approvers={finance.approvers} accountId={me} onDone={() => budget.refetch()} />
      )}

      <Modal show={form?.kind === 'payment'} onHide={close} size="lg" centered scrollable>
        <Modal.Header closeButton><Modal.Title as="h2" className="h5">Record payment · {form?.node?.code}</Modal.Title></Modal.Header>
        <Modal.Body>
          {project && form?.kind === 'payment' && (
            <ExpenditureForm
              project={project}
              budgetLines={lines}
              staff={finance.staff}
              initialValue={{ budgetLineId: form.line.$id, budgetItem: form.budgetItem || '' }}
              submitting={save.isPending}
              onCancel={close}
              onSubmit={(body) => submit(
                { url: '/api/finance/expenditures', body },
                'Payment saved as a draft. Add the receipt and send it for approval.',
                (data) => data.expenditure?.$id && router.push(`/finance/expenses?projectId=${encodeURIComponent(projectId)}&open=${encodeURIComponent(data.expenditure.$id)}`),
              )}
            />
          )}
        </Modal.Body>
      </Modal>

      <Modal show={form?.kind === 'spent'} onHide={close} size="lg" centered scrollable>
        <Modal.Header closeButton><Modal.Title as="h2" className="h5">Spent · {form?.node?.code}</Modal.Title></Modal.Header>
        <Modal.Body>
          {project && form?.kind === 'spent' && (
            <SpentForm
              project={project}
              budgetLine={form.line}
              budgetLines={lines}
              item={form.item}
              staff={finance.staff}
              approvers={finance.approvers}
              accountId={me}
              submitting={spent.isPending}
              onCancel={close}
              onSubmit={async (body) => {
                try {
                  await spent.mutateAsync(body);
                  showToast('Sent for approval. Actual changes once it is approved.', 'success');
                  close();
                } catch (e) {
                  showToast(e.message, 'danger');
                  if (e.draftId) close();
                }
              }}
            />
          )}
        </Modal.Body>
      </Modal>

      <Modal show={form?.kind === 'locked'} onHide={close} centered>
        <Modal.Header closeButton><Modal.Title as="h2" className="h5">Spent · {form?.node?.code}</Modal.Title></Modal.Header>
        <Modal.Body>
          {form?.kind === 'locked' && (() => {
            const { node, line, activity } = form;
            const mine = line && line.createdBy === me && ['draft', 'returned'].includes(line.status);
            const sentTo = line?.assignedReviewerId && finance.approvers.find((p) => p.accountId === line.assignedReviewerId)?.name;
            let text;
            let next = null;
            if (!line) {
              text = 'This activity has no Finance budget yet. Spending can be entered once it has one and it is approved.';
              if (canBudget && activity) next = <Button onClick={() => setForm({ kind: 'budget', node, activity })}><i className="bi bi-plus-lg me-1" aria-hidden="true" />Add budget</Button>;
              else if (canBudget) next = <Button onClick={() => { close(); setShowSetup(true); }}>Set up budgets from the logframe</Button>;
            } else if (mine) {
              text = line.status === 'returned'
                ? 'This budget was returned for correction. Correct it and send it again; spending opens once it is approved.'
                : 'This budget is still a draft: it has not been sent for approval. Send it to a Budget Approver; spending opens once it is approved.';
              next = <Button onClick={() => setForm({ kind: 'budget', node, activity, line })}><i className="bi bi-send me-1" aria-hidden="true" />Send budget for approval</Button>;
            } else if (['draft', 'returned'].includes(line.status)) {
              text = `This budget is a draft prepared by ${line.createdByName || 'someone else'}. Only they can send it for approval; spending opens once it is approved.`;
            } else if (line.status === 'rejected') {
              text = 'This budget was rejected. Add a new budget for the activity to enter spending.';
            } else {
              text = `This budget is waiting for approval${sentTo ? ` by ${sentTo}` : ''}. Spending opens as soon as it is approved.`;
            }
            return (
              <>
                <p className="mb-1"><b>{form.item.detail}</b></p>
                <p>{text}</p>
                <div className="d-flex justify-content-end gap-2">
                  <Button variant="secondary" onClick={close}>Close</Button>
                  {next}
                </div>
              </>
            );
          })()}
        </Modal.Body>
      </Modal>

      <Modal show={form?.kind === 'comment'} onHide={close} centered>
        <Modal.Header closeButton><Modal.Title as="h2" className="h5">Comment · {form?.node?.code}</Modal.Title></Modal.Header>
        <Modal.Body>
          {form?.kind === 'comment' && (
            <Form onSubmit={async (e) => { e.preventDefault(); if (await writeNote(form.node, form.item, { comment })) { showToast('Comment saved.', 'success'); close(); } }}>
              <Form.Group controlId="line-comment" className="mb-3">
                <Form.Label className="fw-semibold">{form.item.detail}</Form.Label>
                <Form.Control as="textarea" rows={4} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} autoFocus placeholder="e.g. Paid for 12 of the 15 associates; the rest next month" />
                <Form.Text>{comment.length}/1000. Leave empty to remove the comment.</Form.Text>
              </Form.Group>
              <div className="d-flex justify-content-end gap-2">
                <Button variant="secondary" onClick={close} disabled={saveNote.isPending}>Cancel</Button>
                <Button type="submit" disabled={saveNote.isPending}>{saveNote.isPending && <Spinner size="sm" className="me-1" />}Save comment</Button>
              </div>
            </Form>
          )}
        </Modal.Body>
      </Modal>

      <Modal show={form?.kind === 'budget'} onHide={close} size="lg" centered>
        <Modal.Header closeButton><Modal.Title as="h2" className="h5">{form?.line ? 'Edit budget' : 'Add budget'} · {form?.node?.code}</Modal.Title></Modal.Header>
        <Modal.Body>
          {form?.kind === 'budget' && (
            <Alert variant="light" className="border small">
              This is the activity&apos;s budget. What was actually spent is not typed here: once this budget is approved, use <b>Spent</b> beside each budget line on the Detailed budget, and Actual fills in as those are approved.
            </Alert>
          )}
          {project && form?.kind === 'budget' && (
            <BudgetLineForm
              project={project}
              activities={budget.data?.activities || []}
              budgetLines={lines}
              approvers={finance.approvers}
              initialValue={form.line || { activityId: form.activity.$id, originalAmount: form.node.budgetAmount || '', notes: `From the logframe, activity ${form.node.code}: ${form.node.title}` }}
              submitting={save.isPending}
              onCancel={close}
              onSubmit={(body) => submit(
                form.line ? { url: `/api/finance/budget-lines/${form.line.$id}`, method: 'PATCH', body } : { url: '/api/finance/budget-lines', body },
                'Budget sent for approval.',
              )}
            />
          )}
        </Modal.Body>
      </Modal>

      <Modal show={form?.kind === 'move'} onHide={close} size="lg" centered>
        <Modal.Header closeButton><Modal.Title as="h2" className="h5">Change budget · {form?.node?.code}</Modal.Title></Modal.Header>
        <Modal.Body>
          {project && form?.kind === 'move' && (
            <>
              <p className="small text-muted">Approved budgets are not overwritten. To change one, move money from another activity to this one (or the other way); the change is approved like any other.</p>
              <ReallocationForm
                project={project}
                budgetLines={lines}
                approvers={finance.approvers}
                initialValue={{ toBudgetLineId: form.line.$id }}
                submitting={save.isPending}
                onCancel={close}
                onSubmit={(body) => submit({ url: '/api/finance/reallocations', body }, 'Budget change sent for approval.')}
              />
            </>
          )}
        </Modal.Body>
      </Modal>
    </FinanceWorkspace>
  );
}

export default function DetailedBudgetPage({ params }) {
  return (
    <Suspense fallback={<AppLayout><div className="text-center py-5"><Spinner animation="border" /></div></AppLayout>}>
      <DetailedBudgetContent params={params} />
    </Suspense>
  );
}
