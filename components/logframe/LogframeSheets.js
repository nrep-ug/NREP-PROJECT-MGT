'use client';

import { Fragment, useMemo, useState } from 'react';
import { Form } from 'react-bootstrap';
import { LEVEL_LABELS, STATUSES, STATUS_LABELS, budgetLinesWithActuals, parseBudgetLines } from '@/lib/logframe/logframeDomain';
import { StatusBar } from './LogframeOverview';
import StatusPin, { statusColor } from './StatusPin';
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
  if (!canEditStatus) return <StatusPin status={node.status} withLabel />;
  return (
    <div className={styles.statusEdit}>
      <StatusPin status={node.status} />
      <Form.Select
        size="sm"
        className={styles.statusSelect}
        style={{ borderLeftColor: statusColor(node.status) }}
        aria-label={`Status of activity ${node.code}`}
        value={node.status}
        disabled={savingId === node.$id}
        onChange={(e) => onStatus(node, e.target.value)}
      >
        {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
      </Form.Select>
    </div>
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
 * timeline by quarter and month | Status.
 * No money: the workplan is for the whole team; amounts are in the detailed budget.
 * Columns with nothing in them anywhere are left out.
 */
export function WorkplanSheet({ tree, items, indicators, canEditStatus, onStatus, savingId }) {
  const [openRows, setOpenRows] = useState(() => new Set());
  const rows = useMemo(() => flatten(tree), [tree]);
  const statements = useMemo(() => new Map(indicators.map((i) => [i.code, i.statement])), [indicators]);
  const { has, years } = useMemo(() => {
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
    };
  }, [items, indicators]);

  const textCols = ['description', 'indicator', 'deliverable', 'partners', 'resources', 'mov', 'responsible'].filter((k) => has[k]);
  const HEAD = { description: 'Description', indicator: 'Indicator', deliverable: 'Deliverable / Milestone', partners: 'Partner', resources: 'Resources', mov: 'Means of Verification (MOV)', responsible: 'Responsible' };
  const headRows = years.length ? 3 : 1;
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
                  return <td key={`${y}${m}`} className={styles.month} data-on={on || undefined} style={on ? { background: statusColor(n.status) } : undefined}>{on && <span className="visually-hidden">Planned {m} {y}</span>}</td>;
                }))}
                <td className={styles.statusCol}><StatusCell node={n} canEditStatus={canEditStatus} onStatus={onStatus} savingId={savingId} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Variance cell: red when more was spent than budgeted. */
function VarianceCell({ byCurrency, single, rowSpan }) {
  const over = Object.values(byCurrency || {}).some((n) => n < 0);
  return <td rowSpan={rowSpan} className={`${styles.money} ${over ? styles.over : ''}`}>{amounts(byCurrency, single)}</td>;
}

/**
 * The detailed budget sheet: Activities | Details | Quantity | Frequency |
 * No. of people | Unit cost | Total | Budget heading | Actual | Variance,
 * with the activity cell merged over its lines and a sub-total after each
 * outcome. Actual is approved spending in Finance: per budget line when the
 * payment named the line, otherwise on the activity; Variance = budget − actual.
 * filtered: totals cover whole outcomes, so they are left out while searching.
 * actionsFor(activity): optional Finance buttons, in a last column.
 * lineAction(activity, line): optional button in each budget line's Actual cell.
 * lineStatus(activity, line) / lineComment(activity, line): when given, Status
 * is shown for each budget line (an activity without lines keeps its own) and
 * a Comments column follows it.
 */
export function BudgetSheet({ tree, totals, filtered, canEditStatus, onStatus, savingId, outside, actionsFor, lineAction, lineStatus, lineComment }) {
  const all = useMemo(() => flatten(tree), [tree]);
  const currencies = [...new Set([...currenciesIn(all), ...Object.keys(totals.actualByCurrency || {})])];
  const single = currencies.length === 1;
  const unit = single ? ` (${currencies[0]})` : '';
  const withUnits = all.some((n) => parseBudgetLines(n).some((l) => l.quantity));
  const withHeading = all.some((n) => parseBudgetLines(n).some((l) => l.heading));
  const before = 2 + (withUnits ? 4 : 0);
  const actionCell = [
    lineComment ? <td key="note" className={styles.commentCol} /> : null,
    actionsFor ? <td key="act" className={styles.actionCol} /> : null,
  ];

  const totalRow = (key, label, node, kind) => (
    <tr key={key} className={styles.total} data-kind={kind}>
      <th scope="row" colSpan={before}>{label}</th>
      <td className={styles.money}>{amounts(node.budgetByCurrency, single) || '0.00'}</td>
      {withHeading && <td />}
      <td className={styles.money}>{amounts(node.actualByCurrency, single) || '0.00'}</td>
      <VarianceCell byCurrency={node.varianceByCurrency} single={single} />
      <td />
      {actionCell}
    </tr>
  );

  const render = (n) => {
    if (n.level !== 'activity') {
      return (
        <Fragment key={n.code}>
          <tr data-level={n.level} className={styles.groupRow}>
            <th scope="rowgroup" colSpan={before}>{isBand(n) && n.title.includes(labelOf(n)) ? n.title : `${labelOf(n)} ${n.code}: ${n.title}`}</th>
            {/* Each outcome adds up its outputs, each output its activities. */}
            <td className={styles.money}>{amounts(n.budgetByCurrency, single)}</td>
            {withHeading && <td />}
            <td className={styles.money}>{amounts(n.actualByCurrency, single) || (Object.keys(n.budgetByCurrency || {}).length ? '0.00' : '')}</td>
            <VarianceCell byCurrency={n.varianceByCurrency} single={single} />
            <td />
            {actionCell}
          </tr>
          {n.children.map(render)}
          {!filtered && n.level === 'outcome' && totalRow(`${n.code}-sub`, `Sub-total ${n.code}`, n, 'sub')}
          {!filtered && isBand(n) && totalRow(`${n.code}-total`, `Total ${n.title}`, n, 'phase')}
        </Fragment>
      );
    }
    // Each budget line has its own actual (payments that named it) and variance;
    // spending that named no line shows on its own row; activities with more
    // than one row end with their total, actual and variance.
    const { lines, unassigned } = budgetLinesWithActuals(n);
    const one = (amount) => (amount || amount === 0 ? amounts({ [n.budgetCurrency]: amount }, single) : '');
    const notes = (n.description || '').split('\n').filter(Boolean).map((detail) => ({ kind: 'note', detail }));
    let body = lines.map((l) => ({ kind: 'line', ...l }));
    if (unassigned) body.push({ kind: 'unassigned', detail: 'Spent on the activity, not assigned to a budget line', actual: unassigned });
    if (lines.length > 1 || unassigned) body.push({ kind: 'total', detail: `Total for activity ${n.code}` });
    if (!lines.length && n.budgetAmount) body = [{ kind: 'single', detail: n.resources || '', total: n.budgetAmount }];
    body = [...body, ...notes];
    if (!body.length) body = [{ kind: 'note', detail: '' }];
    const money3 = (l) => {
      if (l.kind === 'line') return [one(l.actual), <VarianceCell key="v" byCurrency={{ [n.budgetCurrency]: l.variance }} single={single} />];
      if (l.kind === 'unassigned') return [one(l.actual), <td key="v" />];
      if (l.kind === 'total' || l.kind === 'single') {
        return [amounts(n.actualByCurrency, single) || '0.00', <VarianceCell key="v" byCurrency={n.varianceByCurrency} single={single} />];
      }
      return ['', <td key="v" />];
    };
    return body.map((l, i) => {
      const [actual, variance] = money3(l);
      return (
        <tr key={`${n.code}-${i}`} data-level="activity" data-first={i === 0 || undefined} className={l.kind === 'total' ? styles.activityTotal : undefined}>
          {i === 0 && <th scope="rowgroup" rowSpan={body.length} className={styles.activityCell}><b>{labelOf(n)} {n.code}:</b> {n.title}</th>}
          <td className={l.kind === 'note' || l.kind === 'unassigned' ? styles.note : undefined}>
            {l.detail}
          </td>
          {withUnits && (
            <>
              <td className={styles.qty}>{l.quantity ? number(l.quantity) : ''}</td>
              <td className={styles.qty}>{l.frequency ? number(l.frequency) : ''}</td>
              <td className={styles.qty}>{l.people ? number(l.people) : ''}</td>
              <td className={styles.money}>{l.unitCost ? money(l.unitCost) : ''}</td>
            </>
          )}
          <td className={styles.money}>{l.kind === 'total' ? amounts(n.budgetByCurrency, single) : l.total ? one(l.total) : ''}</td>
          {withHeading && <td>{l.heading || ''}</td>}
          <td className={styles.money}>
            {actual}
            {lineAction && l.kind === 'line' && <div className={styles.actualAction}>{lineAction(n, l)}</div>}
          </td>
          {variance}
          {lineStatus ? (
            <td className={styles.statusCol}>
              {l.kind === 'line' ? lineStatus(n, l) : l.kind === 'single' ? <StatusCell node={n} canEditStatus={canEditStatus} onStatus={onStatus} savingId={savingId} /> : null}
            </td>
          ) : i === 0 && <td rowSpan={body.length} className={styles.statusCol}><StatusCell node={n} canEditStatus={canEditStatus} onStatus={onStatus} savingId={savingId} /></td>}
          {lineComment && <td className={styles.commentCol}>{l.kind === 'line' ? lineComment(n, l) : null}</td>}
          {i === 0 && actionsFor && <td rowSpan={body.length} className={styles.actionCol}>{actionsFor(n)}</td>}
        </tr>
      );
    });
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
            <th scope="col" className={styles.money} title="Approved spending recorded in Finance">Actual{unit}</th>
            <th scope="col" className={styles.money} title="Budget minus actual. Red: more spent than budgeted.">Variance{unit}</th>
            <th scope="col" className={styles.statusCol}>Status</th>
            {lineComment && <th scope="col" className={styles.commentCol}>Comments</th>}
            {actionsFor && <th scope="col" className={styles.actionCol}>Finance</th>}
          </tr>
        </thead>
        <tbody>
          {tree.map(render)}
          {!filtered && totalRow('overall', `Overall Total${unit}`, totals, 'overall')}
        </tbody>
      </table>
      {Object.keys(outside || {}).length > 0 && (
        <p className={styles.outside}>
          Also approved in Finance but not linked to a logframe activity: {amounts(outside, false)}. Link the budget line to a project activity set up from the logframe to count it here.
        </p>
      )}
    </div>
  );
}
