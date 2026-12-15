'use client';

import Link from 'next/link';
import { Fragment, useMemo, useState } from 'react';
import { LEVEL_LABELS, parseBudgetLines, plannedSpan } from '@/lib/logframe/logframeDomain';
import { formatCurrency } from '@/lib/financeFormat';
import { StatusCell } from './LogframeSheets';
import styles from './LogframeMatrix.module.css';

const LEVELS = ['goal', 'pathway', 'outcome', 'output', 'activity'];
const MEANING = {
  goal: 'the overall aim',
  pathway: 'a main area of work',
  outcome: 'the change we want to see',
  output: 'what we deliver',
  activity: 'what we do',
};

const labelOf = (n) => n.levelLabel || LEVEL_LABELS[n.level];
const budgetText = (byCurrency) => Object.entries(byCurrency || {}).map(([c, n]) => formatCurrency(n, c)).join(' + ');
const month = (ym, year = true) => new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'short', ...(year && { year: 'numeric' }) });
const oneLine = (text) => String(text || '').split('\n').map((s) => s.trim()).filter(Boolean).join(' / ');

function spanText(node) {
  const span = plannedSpan(node);
  if (!span) return '';
  if (span.start === span.end) return month(span.start);
  const sameYear = span.start.slice(0, 4) === span.end.slice(0, 4);
  return `${month(span.start, !sameYear)} – ${month(span.end)}`;
}

const day = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const peopleIn = (events) => events.reduce((sum, e) => sum + e.people, 0);

/** The participant-log events held under an activity, oldest first. */
function EventList({ events }) {
  return (
    <ul className={styles.eventList}>
      {events.map((e) => (
        <li key={e.$id}>
          <span className={styles.eventDate}>{day(e.date)}</span> {e.title}{e.district && !e.title.includes(e.district) ? `, ${e.district}` : ''}
          {' '}· {e.people.toLocaleString('en-GB')} people{e.partner ? ' · partner event' : ''}
        </li>
      ))}
    </ul>
  );
}

/** The longer text behind a row, shown only when someone asks for it. */
function detailsOf(node) {
  return [
    ['Events in the participant log', node.events?.length ? <EventList events={node.events} /> : null],
    ['Description', node.description],
    ['Deliverable', node.deliverable],
    ['Partners', node.partners],
    // Itemised budgets have their own view.
    ['Resources', parseBudgetLines(node).length ? '' : node.resources],
    ['How we check it', node.meansOfVerification],
  ].filter(([, text]) => text);
}

/**
 * The logframe matrix: one row per result or activity, read left to right:
 * what | indicators | how we check it | who and when | budget | status.
 * Columns nobody has filled in are left out and named above the table.
 */
export default function LogframeMatrix({ projectId, tree, items, indicators, canViewBudget, canEditStatus, onStatus, savingId }) {
  const [withActivities, setWithActivities] = useState(true);
  const [opened, setOpened] = useState(() => new Set());

  const { shown, missing } = useMemo(() => {
    const has = {
      indicators: indicators.length > 0,
      'means of verification': items.some((i) => i.meansOfVerification),
      'responsible person': items.some((i) => i.responsible || i.people?.length),
      'planned months': items.some((i) => i.plannedMonths?.length),
      ...(canViewBudget && { budget: items.some((i) => i.budgetAmount) }),
    };
    return {
      shown: [
        has.indicators && { key: 'indicators', label: 'Indicators' },
        has['means of verification'] && { key: 'check', label: 'How we check it' },
        (has['responsible person'] || has['planned months']) && { key: 'who', label: 'Who and when' },
        has.budget && { key: 'budget', label: 'Budget' },
      ].filter(Boolean),
      missing: Object.keys(has).filter((k) => !has[k]),
    };
  }, [items, indicators, canViewBudget]);
  const levels = LEVELS
    .filter((level) => items.some((i) => i.level === level))
    .map((level) => ({ level, label: labelOf(items.find((i) => i.level === level)) }));

  const toggle = (code) => setOpened((prev) => {
    const next = new Set(prev);
    if (next.has(code)) next.delete(code); else next.add(code);
    return next;
  });

  const cell = (node, key) => {
    if (key === 'indicators') {
      if (node.indicators.length) {
        return <ul className={styles.list}>{node.indicators.map((i) => <li key={i.code}><b>{i.code}</b> {i.statement}</li>)}</ul>;
      }
      return node.indicatorRefs?.length ? <span className={styles.muted}>Counts towards {node.indicatorRefs.join(', ')}</span> : null;
    }
    if (key === 'check') return node.meansOfVerification ? <div className={styles.short}>{node.meansOfVerification}</div> : null;
    if (key === 'who') {
      const who = oneLine(node.responsible);
      const when = spanText(node);
      const people = (node.people || []).join(', ');
      return people || who || when ? <>{people && <b className={styles.who}>{people}</b>}{who && <span className={people ? styles.muted : styles.who}>{who}</span>}{when && <span className={styles.muted}>{when}</span>}</> : null;
    }
    return budgetText(node.budgetByCurrency);
  };

  const render = (node) => {
    if (node.level === 'activity' && !withActivities) return null;
    const details = detailsOf(node);
    const isOpen = opened.has(node.code);
    return (
      <Fragment key={node.code}>
        <tr data-level={node.level}>
          <td data-label="Code" data-col="code">
            <b>{node.code}</b>
            <span>{labelOf(node)}</span>
          </td>
          <th scope="row">
            <span className={styles.title}>{node.title}</span>
            {node.events?.length > 0 && (
              <span className={styles.eventCount}>
                <i className="bi bi-people me-1" aria-hidden="true" />
                {node.events.length} {node.events.length === 1 ? 'event' : 'events'} · {peopleIn(node.events).toLocaleString('en-GB')} people
              </span>
            )}
            {node.activityId && <Link className={styles.open} href={`/projects/${projectId}/milestones/${node.activityId}`}>Open activity</Link>}
            {details.length > 0 && (
              <button type="button" className={styles.more} aria-expanded={isOpen} onClick={() => toggle(node.code)}>
                {isOpen ? 'Hide details' : 'Show details'}
              </button>
            )}
          </th>
          {shown.map((c) => <td key={c.key} data-label={c.label} data-col={c.key}>{cell(node, c.key)}</td>)}
          <td data-label="Status" data-col="status">
            <StatusCell node={node} canEditStatus={canEditStatus} onStatus={onStatus} savingId={savingId} />
            {node.level !== 'activity' && node.activityCount > 0 && (
              <span className={styles.muted}>{node.statusCounts?.completed || 0} of {node.activityCount} done</span>
            )}
          </td>
        </tr>
        {isOpen && (
          <tr className={styles.details}>
            <td aria-hidden="true" />
            <td colSpan={shown.length + 2}>
              <dl>{details.map(([label, text]) => <div key={label}><dt>{label}</dt><dd>{text}</dd></div>)}</dl>
            </td>
          </tr>
        )}
        {node.children.map(render)}
      </Fragment>
    );
  };

  return (
    <>
      <div className={styles.guide}>
        {levels.map(({ level, label }) => (
          <span key={level}><i data-level={level} aria-hidden="true" /><b>{label}</b> {label === 'Phase' ? 'a stage of the project' : MEANING[level]}</span>
        ))}
        <label className={styles.switch}>
          <input type="checkbox" checked={withActivities} onChange={(e) => setWithActivities(e.target.checked)} />
          Show activities
        </label>
      </div>
      {missing.length > 0 && (
        <p className={styles.missing}>
          <i className="bi bi-info-circle" aria-hidden="true" /> Not filled in yet for this project: {missing.join(', ')}. Add them to the logframe file and import it again.
        </p>
      )}
      <div className={styles.wrap}>
        <table className={styles.matrix}>
          <thead>
            <tr>
              <th scope="col" data-col="code">Code</th>
              <th scope="col">Result or activity</th>
              {shown.map((c) => <th key={c.key} scope="col" data-col={c.key}>{c.label}</th>)}
              <th scope="col" data-col="status">Status</th>
            </tr>
          </thead>
          <tbody>{tree.map(render)}</tbody>
        </table>
      </div>
    </>
  );
}
