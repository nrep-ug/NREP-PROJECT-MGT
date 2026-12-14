'use client';

import { Fragment, useMemo, useState } from 'react';
import { Form } from 'react-bootstrap';
import { LEVEL_LABELS, STATUSES, STATUS_LABELS, parseBudgetLines } from '@/lib/logframe/logframeDomain';
import { StatusBar } from './LogframeOverview';
import styles from './LogframeSheets.module.css';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG_TEXT = 220;

const number = (n) => Number(n).toLocaleString('en-GB', { maximumFractionDigits: 2 });
const money = (n) => Number(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const labelOf = (n) => n.levelLabel || LEVEL_LABELS[n.level];
const isBand = (n) => n.level === 'goal' || n.level === 'pathway';
const flatten = (nodes) => nodes.flatMap((n) => [n, ...flatten(n.children)]);

/** "GBP 1,000.00", or just the figure when the column heading names the currency. */
function amounts(byCurrency, single) {
  return Object.entries(byCurrency || {}).map(([c, n]) => (single ? money(n) : `${c} ${money(n)}`)).join(' + ');
}

function currenciesIn(rows) {
  return [...new Set(rows.flatMap((n) => Object.keys(n.budgetByCurrency || {})))];
}

export function StatusCell({ node, canEditStatus, onStatus, savingId }) {
  if (node.level !== 'activity') return <StatusBar counts={node.statusCounts || {}} total={node.activityCount} />;
  if (!canEditStatus) return <span className={styles.status} data-status={node.status}>{STATUS_LABELS[node.status] || node.status}</span>;
  return (
    <Form.Select
      size="sm"
      className={styles.statusSelect}
      data-status={node.status}
      aria-label={`Status of activity ${node.code}`}
      value={node.status}
      disabled={savingId === node.$id}
      onChange={(e) => onStatus(node, e.target.value)}
    >
      {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
    </Form.Select>
  );
}

/** A worksheet cell: long text is cut to a few lines until the row is opened. */
function TextCell({ text, full, onMore }) {
  if (!text) return null;
  const long = text.length > LONG_TEXT || text.split('\n').length > 6;
  return (
    <>
      <div className={long && !full ? styles.cut : styles.text}>{text}</div>
      {long && <button type="button" className={styles.more} onClick={onMore}>{full ? 'Show less' : 'Show more'}</button>}
    </>
  );
}

/** True when the activities carry itemised budget lines (a detailed budget). */
export function hasBudgetLines(items) {
  return items.some((i) => i.level === 'activity' && parseBudgetLines(i).length > 0);
}

/**
 * The donor workplan sheet: No. | Pathways / Activities | Description |
 * Indicator | Deliverable | Partner | Resources | MoV | Responsible |
 * timeline by quarter and month | Budget | Status.
 * Columns with nothing in them anywhere are left out.
 */
export function WorkplanSheet({ tree, items, indicators, canViewBudget, canEditStatus, onStatus, savingId }) {
  const [openRows, setOpenRows] = useState(() => new Set());
  const rows = useMemo(() => flatten(tree), [tree]);
  const statements = useMemo(() => new Map(indicators.map((i) => [i.code, i.statement])), [indicators]);
  const { has, years, currencies } = useMemo(() => {
    const months = items.flatMap((i) => i.plannedMonths || []);
    return {
      has: {
        description: items.some((i) => i.description || i.level === 'outcome'),
        indicator: indicators.length > 0,
        deliverable: items.some((i) => i.deliverable),
        partners: items.some((i) => i.partners),
        // Itemised budgets have their own sheet.
        resources: items.some((i) => i.resources && !parseBudgetLines(i).length),
        mov: items.some((i) => i.meansOfVerification),
        responsible: items.some((i) => i.responsible || i.people?.length),
      },
      years: [...new Set(months.map((m) => m.slice(0, 4)))].sort(),
      currencies: [...new Set(items.filter((i) => i.budgetAmount).map((i) => i.budgetCurrency))],
    };
  }, [items, indicators]);

  const textCols = ['description', 'indicator', 'deliverable', 'partners', 'resources', 'mov', 'responsible'].filter((k) => has[k]);
  const HEAD = { description: 'Description', indicator: 'Indicator', deliverable: 'Deliverable / Milestone', partners: 'Partner', resources: 'Resources', mov: 'Means of Verification (MOV)', responsible: 'Responsible' };
  const headRows = years.length ? 3 : 1;
  const single = currencies.length === 1;
  const toggle = (code) => setOpenRows((prev) => {
    const next = new Set(prev);
    if (next.has(code)) next.delete(code); else next.add(code);
    return next;
  });

  const indicatorText = (n) => (n.indicators.length
    ? n.indicators.map((i) => `${i.code} ${i.statement}`)
    : (n.indicatorRefs || []).map((c) => `${c} ${statements.get(c) || ''}`)).join('\n');

  return (
    <div className={styles.wrap} tabIndex={0} role="region" aria-label="Workplan table, scrolls sideways">
      <table className={styles.sheet}>
        <thead>
          <tr>
            <th scope="col" rowSpan={headRows} className={styles.no}>No.</th>
            <th scope="col" rowSpan={headRows} className={styles.name}>Pathways / Activities</th>
            {textCols.map((k) => <th key={k} scope="col" rowSpan={headRows} className={styles[k]}>{HEAD[k]}</th>)}
            {years.map((y) => <th key={y} scope="colgroup" colSpan={12} className={styles.center}>{y} Timeline</th>)}
            {canViewBudget && <th scope="col" rowSpan={headRows} className={styles.money}>Budget{single ? ` (${currencies[0]})` : ''}</th>}
            <th scope="col" rowSpan={headRows} className={styles.statusCol}>Status</th>
          </tr>
          {years.length > 0 && (
            <>
              <tr>{years.flatMap((y) => [1, 2, 3, 4].map((q) => <th key={`${y}q${q}`} scope="colgroup" colSpan={3} className={styles.center}>Q{q}</th>))}</tr>
              <tr>{years.flatMap((y) => MONTHS.map((m) => <th key={`${y}${m}`} scope="col" className={styles.month}>{m}</th>))}</tr>
            </>
          )}
        </thead>
        <tbody>
          {rows.map((n) => {
            const full = openRows.has(n.code);
            const isActivity = n.level === 'activity';
            const planned = new Set(n.plannedMonths || []);
            // As in the workbook: results keep their wording in the Description column.
            const description = isActivity ? n.description : [n.title, n.description].filter(Boolean).join('\n\n');
            const cells = { description, indicator: indicatorText(n), deliverable: n.deliverable, partners: n.partners, resources: parseBudgetLines(n).length ? '' : n.resources, mov: n.meansOfVerification, responsible: [(n.people || []).join(', '), n.responsible].filter(Boolean).join('\n') };
            return (
              <tr key={n.code} data-level={n.level}>
                <td className={styles.no}>{n.code}</td>
                <th scope="row" className={styles.name}>
                  {isActivity ? n.title : isBand(n) ? n.title : `${labelOf(n)} ${n.code}`}
                </th>
                {isBand(n) && textCols.length > 0
                  ? <td colSpan={textCols.length}>{n.description}</td>
                  : textCols.map((k) => <td key={k} className={styles[k]}><TextCell text={cells[k]} full={full} onMore={() => toggle(n.code)} /></td>)}
                {years.flatMap((y) => MONTHS.map((m, i) => {
                  const on = planned.has(`${y}-${String(i + 1).padStart(2, '0')}`);
                  return <td key={`${y}${m}`} className={styles.month} data-on={on || undefined} data-status={on ? n.status : undefined}>{on && <span className="visually-hidden">Planned {m} {y}</span>}</td>;
                }))}
                {canViewBudget && <td className={styles.money}>{amounts(n.budgetByCurrency, single)}</td>}
                <td className={styles.statusCol}><StatusCell node={n} canEditStatus={canEditStatus} onStatus={onStatus} savingId={savingId} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The detailed budget sheet: Activities | Details | Quantity | Frequency |
 * No. of people | Unit cost | Total | Budget heading, with the activity cell
 * merged over its lines and a sub-total after each outcome.
 * filtered: totals cover whole outcomes, so they are left out while searching.
 */
export function BudgetSheet({ tree, totals, filtered, canEditStatus, onStatus, savingId }) {
  const all = useMemo(() => flatten(tree), [tree]);
  const currencies = currenciesIn(all);
  const single = currencies.length === 1;
  const unit = single ? ` (${currencies[0]})` : '';
  const withUnits = all.some((n) => parseBudgetLines(n).some((l) => l.quantity));
  const withHeading = all.some((n) => parseBudgetLines(n).some((l) => l.heading));
  const before = 2 + (withUnits ? 4 : 0);
  const cols = before + 1 + (withHeading ? 1 : 0) + 1;
  const after = cols - before - 1;

  const totalRow = (key, label, byCurrency, kind) => (
    <tr key={key} className={styles.total} data-kind={kind}>
      <th scope="row" colSpan={before}>{label}</th>
      <td className={styles.money}>{amounts(byCurrency, single) || '0.00'}</td>
      <td colSpan={after} />
    </tr>
  );

  const render = (n) => {
    if (n.level !== 'activity') {
      return (
        <Fragment key={n.code}>
          <tr data-level={n.level}><th scope="rowgroup" colSpan={cols}>{isBand(n) && n.title.includes(labelOf(n)) ? n.title : `${labelOf(n)} ${n.code}: ${n.title}`}</th></tr>
          {n.children.map(render)}
          {!filtered && n.level === 'outcome' && totalRow(`${n.code}-sub`, `Sub-total ${n.code}`, n.budgetByCurrency, 'sub')}
          {!filtered && isBand(n) && totalRow(`${n.code}-total`, `Total ${n.title}`, n.budgetByCurrency, 'phase')}
        </Fragment>
      );
    }
    const lines = parseBudgetLines(n);
    const notes = (n.description || '').split('\n').filter(Boolean).map((detail) => ({ detail, note: true }));
    let body = [...lines, ...notes];
    if (!lines.length && n.budgetAmount) body = [{ detail: n.resources || '', total: n.budgetAmount, heading: '' }, ...notes];
    if (!body.length) body = [{ detail: '', note: true }];
    return body.map((l, i) => (
      <tr key={`${n.code}-${i}`} data-level="activity" data-first={i === 0 || undefined}>
        {i === 0 && <th scope="rowgroup" rowSpan={body.length} className={styles.activityCell}><b>{labelOf(n)} {n.code}:</b> {n.title}</th>}
        <td className={l.note ? styles.note : undefined}>{l.detail}</td>
        {withUnits && (
          <>
            <td className={styles.qty}>{l.quantity ? number(l.quantity) : ''}</td>
            <td className={styles.qty}>{l.frequency ? number(l.frequency) : ''}</td>
            <td className={styles.qty}>{l.people ? number(l.people) : ''}</td>
            <td className={styles.money}>{l.unitCost ? money(l.unitCost) : ''}</td>
          </>
        )}
        <td className={styles.money}>{l.total ? amounts({ [n.budgetCurrency]: l.total }, single) : ''}</td>
        {withHeading && <td>{l.heading}</td>}
        {i === 0 && <td rowSpan={body.length} className={styles.statusCol}><StatusCell node={n} canEditStatus={canEditStatus} onStatus={onStatus} savingId={savingId} /></td>}
      </tr>
    ));
  };

  return (
    <div className={styles.wrap} tabIndex={0} role="region" aria-label="Detailed budget table, scrolls sideways">
      <table className={`${styles.sheet} ${styles.budget}`}>
        <thead>
          <tr>
            <th scope="col" className={styles.activityCol}>Activities</th>
            <th scope="col" className={styles.detailCol}>Details</th>
            {withUnits && (
              <>
                <th scope="col" className={styles.qty}>Quantity</th>
                <th scope="col" className={styles.qty}>Frequency</th>
                <th scope="col" className={styles.qty}>No. of Personnel</th>
                <th scope="col" className={styles.money}>Unit Cost{unit}</th>
              </>
            )}
            <th scope="col" className={styles.money}>Total{unit}</th>
            {withHeading && <th scope="col" className={styles.headingCol}>Budget heading</th>}
            <th scope="col" className={styles.statusCol}>Status</th>
          </tr>
        </thead>
        <tbody>
          {tree.map(render)}
          {!filtered && totalRow('overall', `Overall Total${unit}`, totals.budgetByCurrency, 'overall')}
        </tbody>
      </table>
    </div>
  );
}
