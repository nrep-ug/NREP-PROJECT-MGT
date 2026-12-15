'use client';

import { useMemo, useState } from 'react';
import Papa from 'papaparse';
import { Alert, Button, Form, Modal, Spinner } from 'react-bootstrap';
import { useLogframe, useLogframeImport, useLogframeStatus } from '@/hooks/useLogframe';
import { LEVEL_LABELS, STATUSES, STATUS_LABELS, TEMPLATE_COLUMNS } from '@/lib/logframe/logframeDomain';
import { formatCurrency } from '@/lib/financeFormat';
import MetricCard from '@/components/ui/MetricCard';
import SectionCard from '@/components/ui/SectionCard';
import EmptyState from '@/components/ui/EmptyState';
import DownloadExcelButton, { excelFileName } from '@/components/ui/DownloadExcelButton';
import { logframeSheets } from '@/lib/logframe/exportRows';
import LogframeMatrix from './LogframeMatrix';
import SetUpActivities from './SetUpActivities';
import { ResultsOverview } from './LogframeOverview';
import { BudgetSheet, WorkplanSheet, hasBudgetLines } from './LogframeSheets';
import styles from './Logframe.module.css';

const fmt = (n) => Number(n || 0).toLocaleString('en-UG');
const budgetText = (byCurrency) => Object.entries(byCurrency || {}).map(([c, n]) => formatCurrency(n, c)).join(' + ');

const TEMPLATE_EXAMPLE = [
  { Code: '1', Level: 'Pathway', 'Level name': 'Pathway', Title: 'Learn' },
  { Code: '1.1', Level: 'Outcome', 'Level name': 'Outcome', Title: 'Actors build a culture of learning', Indicators: '1.1.a Level of collaboration among actors' },
  { Code: '1.1.1', Level: 'Output', 'Level name': 'Output', Title: 'Learning products co-generated', Indicators: '1.1.1.a Number of learning products' },
  {
    Code: '1.1.1.1', Level: 'Activity', 'Level name': 'Activity', Title: 'Co-develop learning tools with partners', Description: 'Why and how the activity is done',
    Indicators: '1.1.1.a', Deliverable: 'Five learning products', Partners: 'Partner organisations', Resources: 'Facilitators, venue',
    'Means of verification': 'Reports, attendance sheets', Responsible: 'Project Manager', Status: 'Not started', Budget: '16805', Currency: 'EUR', 'Planned months': '2026-06; 2026-07',
  },
];

function downloadTemplate() {
  const csv = Papa.unparse({ fields: TEMPLATE_COLUMNS, data: TEMPLATE_EXAMPLE.map((r) => TEMPLATE_COLUMNS.map((c) => r[c] || '')) });
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'logframe-template.csv' });
  a.click();
  URL.revokeObjectURL(url);
}

/** Keep a node when it, or something under it, matches the filters. */
function filterTree(nodes, matches) {
  const out = [];
  for (const node of nodes) {
    const children = filterTree(node.children, matches);
    if (matches(node) || children.length) out.push({ ...node, children });
  }
  return out;
}

function ImportModal({ show, onHide, projectId, hasItems }) {
  const importer = useLogframeImport(projectId);
  const [rows, setRows] = useState(null);
  const [fileName, setFileName] = useState('');
  const [check, setCheck] = useState(null);
  const [removeMissing, setRemoveMissing] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(null);

  const reset = () => { setRows(null); setFileName(''); setCheck(null); setRemoveMissing(false); setError(''); setSaved(null); importer.reset(); };

  const onFile = (file) => {
    reset();
    if (!file) return;
    setFileName(file.name);
    Papa.parse(file, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (h) => h.replace(/^﻿/, '').trim(),
      complete: async (result) => {
        const missing = ['Code', 'Level', 'Title'].filter((c) => !result.meta.fields?.includes(c));
        if (missing.length) { setError(`The file needs the template's columns. Missing: ${missing.join(', ')}.`); return; }
        setRows(result.data);
        try {
          setCheck(await importer.mutateAsync({ rows: result.data, apply: false, source: file.name }));
        } catch (e) { setError(e.message); }
      },
      error: (e) => setError(`Could not read the file: ${e.message}`),
    });
  };

  const save = async () => {
    setError('');
    try {
      const result = await importer.mutateAsync({ rows, apply: true, removeMissing, source: fileName });
      if (!result.applied) { setCheck(result); return; }
      setSaved(result.saved);
    } catch (e) { setError(e.message); }
  };

  const c = check?.counts;
  return (
    <Modal show={show} onHide={() => { reset(); onHide(); }} centered size="lg" scrollable>
      <Modal.Header closeButton><Modal.Title as="h2" className="h5">Import logframe</Modal.Title></Modal.Header>
      <Modal.Body>
        {saved ? (
          <Alert variant="success" className="mb-0">
            Saved: {fmt(saved.created)} added, {fmt(saved.updated)} updated, {fmt(saved.unchanged)} unchanged{saved.removed ? `, ${fmt(saved.removed)} removed` : ''}; {fmt(saved.indicators)} indicators.
          </Alert>
        ) : (
          <>
            <p className="small text-muted">
              Use the logframe template (CSV). Each row is a pathway, outcome, output or activity, with its code (1, 1.1, 1.1.1, 1.1.1.1). Items are matched by code, so you can import an updated file later.
              {' '}<Button variant="link" size="sm" className="p-0 align-baseline" onClick={downloadTemplate}>Download the template</Button>
            </p>
            <Form.Group controlId="logframe-file" className="mb-3">
              <Form.Label className="fw-semibold">Template file (.csv)</Form.Label>
              <Form.Control type="file" accept=".csv,text/csv" onChange={(e) => onFile(e.target.files?.[0])} />
            </Form.Group>
            {importer.isPending && <div className="d-flex align-items-center gap-2 small"><Spinner size="sm" /> Checking…</div>}
            {error && <Alert variant="danger">{error}</Alert>}
            {check?.notDeployed && <Alert variant="warning">The logframe tables are not set up yet, so the file can be checked but not saved.</Alert>}
            {c && (
              <>
                <div className="small mb-2">
                  <strong>{fmt(c.rows)} items</strong>: {['pathway', 'outcome', 'output', 'activity', 'goal'].filter((l) => c.byLevel[l]).map((l) => `${fmt(c.byLevel[l])} ${LEVEL_LABELS[l].toLowerCase()}${c.byLevel[l] === 1 ? '' : 's'}`).join(', ')}; {fmt(c.indicators)} indicators.
                  {hasItems && <> {fmt(c.create)} new, {fmt(c.update)} already there.</>}
                </div>
                {check.errors.length > 0 && (
                  <Alert variant="danger">
                    <div className="fw-semibold mb-1">Fix these in the file, then choose it again ({fmt(check.errors.length)}):</div>
                    <ul className={styles.issueList}>{check.errors.map((e) => <li key={e}>{e}</li>)}</ul>
                  </Alert>
                )}
                {check.warnings.length > 0 && (
                  <Alert variant="warning">
                    <div className="fw-semibold mb-1">Worth checking ({fmt(check.warnings.length)}):</div>
                    <ul className={styles.issueList}>{check.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
                  </Alert>
                )}
                {check.errors.length === 0 && c.remove > 0 && (
                  <Form.Check
                    id="logframe-remove-missing"
                    className="small"
                    checked={removeMissing}
                    onChange={(e) => setRemoveMissing(e.target.checked)}
                    label={`Remove the ${fmt(c.remove)} item${c.remove === 1 ? '' : 's'} already in the app that are not in this file`}
                  />
                )}
              </>
            )}
          </>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="link" onClick={() => { reset(); onHide(); }}>{saved ? 'Close' : 'Cancel'}</Button>
        {!saved && (
          <Button className={styles.primaryButton} disabled={!c || check.errors.length > 0 || check.notDeployed || importer.isPending} onClick={save}>
            Save logframe
          </Button>
        )}
      </Modal.Footer>
    </Modal>
  );
}

export default function LogframeTab({ project, showToast }) {
  const projectId = project?.$id;
  const query = useLogframe(projectId);
  const statusMutation = useLogframeStatus(projectId);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [showSetUp, setShowSetUp] = useState(false);
  const [savingId, setSavingId] = useState(null);
  const [view, setView] = useState('matrix');

  const data = query.data;
  const tree = useMemo(() => data?.summary?.tree || [], [data]);
  // The detailed budget shows for itemised budgets, and for anyone who may see amounts when activities have budgets.
  const itemised = useMemo(() => hasBudgetLines(data?.items || []) || Boolean(data?.canViewBudget && data.items.some((i) => i.budgetAmount)), [data]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q && !statusFilter) return tree;
    return filterTree(tree, (n) => {
      if (statusFilter && (n.level !== 'activity' || n.status !== statusFilter)) return false;
      if (!q) return true;
      return [n.code, n.title, n.description, n.responsible, ...(n.people || []), n.partners, ...n.indicators.map((i) => `${i.code} ${i.statement}`)]
        .some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [tree, search, statusFilter]);
  const onStatus = async (node, status) => {
    setSavingId(node.$id);
    try {
      await statusMutation.mutateAsync({ itemId: node.$id, status });
      showToast?.(`Activity ${node.code}: ${STATUS_LABELS[status]}`, 'success');
    } catch (e) {
      showToast?.(e.message, 'danger');
    } finally {
      setSavingId(null);
    }
  };

  if (query.isLoading) return <div className="text-center py-5"><Spinner animation="border" /></div>;
  if (query.isError) return <Alert variant="warning">{query.error.message}</Alert>;

  const t = data.summary.totals;
  const activities = t.byLevel.activity;
  const started = (t.statusCounts.on_track || 0) + (t.statusCounts.in_preparation || 0) + (t.statusCounts.completed || 0) + (t.statusCounts.delayed || 0);
  const importButton = data.canImport && (
    <Button size="sm" className={styles.primaryButton} onClick={() => setShowImport(true)}><i className="bi bi-upload me-1" />Import logframe</Button>
  );

  return (
    <div>
      {data.notDeployed && (
        <Alert variant="info">
          The logframe isn’t set up on the server yet. An administrator needs to run <code>npm run schema:logframe -- --apply</code> once.
        </Alert>
      )}

      {data.items.length === 0 ? (
        <SectionCard>
          <EmptyState
            icon="bi-diagram-3"
            title="No logframe yet"
            text="Import the donor logframe: pathways or outcome areas, outcomes, outputs and activities, with their indicators and budgets. The codes (1.1.1) link activities and budgets to the results they deliver."
            action={(
              <div className="d-flex flex-wrap gap-2 justify-content-center">
                {importButton}
                <Button size="sm" className={styles.secondaryButton} onClick={downloadTemplate}><i className="bi bi-download me-1" />Download template</Button>
              </div>
            )}
          />
        </SectionCard>
      ) : (
        <>
          <div className="row g-3 mb-3">
            <div className="col-sm-6 col-xl-3">
              <MetricCard tone="teal" label="Outcomes · outputs" value={`${fmt(t.byLevel.outcome)} · ${fmt(t.byLevel.output)}`} hint={t.byLevel.pathway ? `Under ${fmt(t.byLevel.pathway)} pathways` : 'In the logframe'} icon="bi-diagram-3" />
            </div>
            <div className="col-sm-6 col-xl-3">
              <MetricCard label="Activities" value={fmt(activities)} hint={`${fmt(t.statusCounts.completed || 0)} completed · ${fmt(t.statusCounts.delayed || 0)} delayed`} icon="bi-list-check" />
            </div>
            <div className="col-sm-6 col-xl-3">
              <MetricCard tone="blue" label="Indicators" value={fmt(t.indicators)} hint="On outcomes and outputs" icon="bi-bullseye" />
            </div>
            <div className="col-sm-6 col-xl-3">
              {data.canViewBudget ? <MetricCard tone="green" label="Activity budget" value={budgetText(t.budgetByCurrency) || '—'} hint={`${fmt(started)} of ${fmt(activities)} activities started`} icon="bi-cash-stack" />
                : <MetricCard tone="green" label="Activities started" value={fmt(started)} hint={`Of ${fmt(activities)} activities`} icon="bi-play-circle" />}
            </div>
          </div>

          <SectionCard
            className="mb-3"
            title="Logframe"
            description={view === 'matrix' ? 'What the project wants to achieve, how it is measured, and who does what. Read each row from left to right.' : view === 'workplan' ? 'Laid out like the donor workbook, for the whole team. Amounts are in the detailed budget.' : 'Budgets add up from activities to outputs and outcomes. Actual is approved spending recorded in Finance.'}
            action={(
              <div className="d-flex flex-wrap justify-content-end gap-2">
                {data.canEditStatus && activities > 0 && (
                  <Button size="sm" className={styles.secondaryButton} onClick={() => setShowSetUp(true)}><i className="bi bi-person-check me-1" />Set up activities</Button>
                )}
                {importButton}
              </div>
            )}
          >
            <div className={styles.toolbar}>
              <div className={styles.viewSwitch} role="group" aria-label="Logframe view">
                <button type="button" aria-pressed={view === 'matrix'} onClick={() => setView('matrix')}><i className="bi bi-grid-3x3 me-1" aria-hidden="true" />Logframe matrix</button>
                <button type="button" aria-pressed={view === 'workplan'} onClick={() => setView('workplan')}><i className="bi bi-table me-1" aria-hidden="true" />Workplan</button>
                {itemised && <button type="button" aria-pressed={view === 'budget'} onClick={() => setView('budget')}><i className="bi bi-cash-stack me-1" aria-hidden="true" />Detailed budget</button>}
              </div>
              <Form.Control className={styles.grow} size="sm" type="search" placeholder="Search code, title, indicator, partner…" aria-label="Search the logframe" value={search} onChange={(e) => setSearch(e.target.value)} />
              <Form.Select size="sm" style={{ width: 'auto' }} aria-label="Filter activities by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All statuses</option>
                {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
              </Form.Select>
              <DownloadExcelButton
                fileName={excelFileName(project?.name, 'logframe')}
                getSheets={() => logframeSheets({ tree, indicators: data.indicators, canViewBudget: data.canViewBudget })}
              />
              <Button size="sm" variant="link" onClick={downloadTemplate}>Template</Button>
            </div>
            {filtered.length === 0 ? (
              <p className="small text-muted mb-0">Nothing matches the search.</p>
            ) : view === 'matrix' ? (
              <LogframeMatrix projectId={projectId} tree={filtered} items={data.items} indicators={data.indicators} canViewBudget={data.canViewBudget} canEditStatus={data.canEditStatus} onStatus={onStatus} savingId={savingId} />
            ) : view === 'workplan' ? (
              <WorkplanSheet tree={filtered} items={data.items} indicators={data.indicators} canEditStatus={data.canEditStatus} onStatus={onStatus} savingId={savingId} />
            ) : (
              <>
              <p className="small text-muted mb-2">
                <i className="bi bi-info-circle me-1" aria-hidden="true" />
                Actual fills itself from approved payments in Finance, per budget line when the payment names its line.
                {' '}<a href={`/finance/budgets?projectId=${encodeURIComponent(projectId)}&fromLogframe=1`}>Create Finance budgets from the logframe</a>
              </p>
              <BudgetSheet tree={filtered} totals={t} outside={data.spendOutsideLogframe} filtered={Boolean(search || statusFilter)} canEditStatus={data.canEditStatus} onStatus={onStatus} savingId={savingId} />
              </>
            )}
          </SectionCard>

          <SectionCard
            title="Results at a glance"
            description={data.canViewBudget ? "Each outcome's share of the activity budget, and how far its activities are." : 'How far the activities under each outcome are.'}
          >
            <ResultsOverview tree={tree} canViewBudget={data.canViewBudget} />
          </SectionCard>
        </>
      )}

      {data.canEditStatus && <SetUpActivities show={showSetUp} onHide={() => setShowSetUp(false)} projectId={projectId} items={data.items} team={data.team || []} showToast={showToast} />}
      {data.canImport && <ImportModal show={showImport} onHide={() => setShowImport(false)} projectId={projectId} hasItems={data.items.length > 0} />}
    </div>
  );
}
