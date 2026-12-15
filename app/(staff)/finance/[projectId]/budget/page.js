'use client';

/**
 * Finance › project › Detailed budget: the donor budget from the logframe,
 * line by line, with Actual (approved payments) and Variance. Finance works
 * from here: record a payment against an activity or one of its budget
 * lines, set up or correct a budget, or move money between activities.
 * Every change goes through the usual Finance approval.
 */
import { Suspense, use, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Alert, Badge, Button, Modal, Spinner } from 'react-bootstrap';
import AppLayout from '@/components/AppLayout';
import BudgetLineForm from '@/components/finance/BudgetLineForm';
import ExpenditureForm from '@/components/finance/ExpenditureForm';
import FinanceWorkspace from '@/components/finance/FinanceWorkspace';
import LogframeBudgetSetup from '@/components/finance/LogframeBudgetSetup';
import ReallocationForm from '@/components/finance/ReallocationForm';
import { BudgetSheet } from '@/components/logframe/LogframeSheets';
import sheetStyles from '@/components/logframe/LogframeSheets.module.css';
import DownloadExcelButton, { excelFileName } from '@/components/ui/DownloadExcelButton';
import EmptyState from '@/components/ui/EmptyState';
import SectionCard from '@/components/ui/SectionCard';
import Toast, { useToast } from '@/components/Toast';
import { useFinanceBudget, useFinanceBudgetSave } from '@/hooks/useFinanceBudget';
import { useFinanceContext } from '@/hooks/useFinanceContext';
import { useLogframe } from '@/hooks/useLogframe';
import { detailedBudgetSheet } from '@/lib/logframe/exportRows';
import { financeLinesByItem } from '@/lib/logframe/financeLines';
import { formatCurrency } from '@/lib/financeFormat';

const WAITING = { submitted: 'Waiting for approval', validated: 'Waiting for approval', draft: 'Draft budget', returned: 'Returned for correction' };

function DetailedBudgetContent({ params }) {
  const { projectId } = use(params);
  const router = useRouter();
  const { user, finance, loading: contextLoading, error: contextError } = useFinanceContext();
  const { toast, showToast, hideToast } = useToast();
  const logframe = useLogframe(projectId);
  const budget = useFinanceBudget(finance ? projectId : null);
  const save = useFinanceBudgetSave(projectId);
  // { kind: 'payment' | 'budget' | 'move', node, line, budgetItem }
  const [form, setForm] = useState(null);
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

  // A small "Pay" button beside each budget line, so the payment names its line.
  const lineAction = canPay ? (node, l) => {
    const line = linked[node.$id]?.line;
    if (line?.status !== 'approved' || !l.key) return null;
    return (
      <Button size="sm" variant="outline-secondary" className={sheetStyles.lineButton} title={`Record a payment for: ${l.detail}`} onClick={() => setForm({ kind: 'payment', node, line, budgetItem: l.key })}>
        <i className="bi bi-plus" aria-hidden="true" />Pay
      </Button>
    );
  } : null;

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
          </div>
          <div className="p-3">
            <BudgetSheet tree={tree} totals={t} outside={logframe.data.spendOutsideLogframe} actionsFor={actionsFor} lineAction={lineAction} />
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

      <Modal show={form?.kind === 'budget'} onHide={close} size="lg" centered>
        <Modal.Header closeButton><Modal.Title as="h2" className="h5">{form?.line ? 'Edit budget' : 'Add budget'} · {form?.node?.code}</Modal.Title></Modal.Header>
        <Modal.Body>
          {project && form?.kind === 'budget' && (
            <BudgetLineForm
              project={project}
              activities={budget.data?.activities || []}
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
