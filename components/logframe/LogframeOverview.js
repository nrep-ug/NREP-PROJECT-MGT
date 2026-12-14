'use client';

import { useMemo } from 'react';
import { LEVEL_LABELS, STATUS_LABELS } from '@/lib/logframe/logframeDomain';
import { formatCurrency } from '@/lib/financeFormat';
import styles from './Logframe.module.css';

const STATUS_ORDER = ['completed', 'on_track', 'in_preparation', 'delayed', 'not_started', 'cancelled'];
const budgetText = (byCurrency) => Object.entries(byCurrency || {}).map(([c, n]) => formatCurrency(n, c)).join(' + ');

/** Stacked bar of activity statuses (completed, on track, … not started). */
export function StatusBar({ counts, total }) {
  if (!total) return null;
  const label = STATUS_ORDER.filter((s) => counts[s]).map((s) => `${counts[s]} ${STATUS_LABELS[s].toLowerCase()}`).join(', ');
  return (
    <div className={styles.statusBar} role="img" aria-label={`${total} activities: ${label}`} title={label}>
      {STATUS_ORDER.filter((s) => counts[s]).map((s) => (
        <span key={s} data-status={s} style={{ width: `${(counts[s] / total) * 100}%` }} />
      ))}
    </div>
  );
}

export function StatusLegend() {
  return (
    <div className={styles.legend}>
      {STATUS_ORDER.map((s) => <span key={s}><i data-status={s} />{STATUS_LABELS[s]}</span>)}
    </div>
  );
}

/** One bar per outcome: share of the budget and how far its activities are. */
export function ResultsOverview({ tree, canViewBudget }) {
  const groups = useMemo(() => {
    const outcomesUnder = (node) => (node.level === 'outcome' ? [node] : node.children.flatMap(outcomesUnder));
    const tops = tree.filter((n) => n.level === 'goal' || n.level === 'pathway');
    if (!tops.length) return [{ head: null, rows: tree.flatMap(outcomesUnder) }];
    return tops.map((t) => ({ head: t, rows: outcomesUnder(t) }));
  }, [tree]);
  const all = groups.flatMap((g) => g.rows);
  if (!all.length) return null;
  // Bars are drawn in the currency that carries most of the budget.
  const totals = {};
  for (const n of all) for (const [c, v] of Object.entries(n.budgetByCurrency || {})) totals[c] = (totals[c] || 0) + v;
  const currency = Object.entries(totals).sort((a, b) => b[1] - a[1])[0]?.[0];
  const max = Math.max(1, ...all.map((n) => n.budgetByCurrency?.[currency] || 0));

  return (
    <div className={styles.overview}>
      {groups.map((g) => (
        <div key={g.head?.code || 'all'} className={styles.overviewGroup}>
          {g.head && (
            <div className={styles.overviewHead}>
              <span><b>{g.head.levelLabel || LEVEL_LABELS[g.head.level]} {g.head.code}</b> {g.head.title}</span>
              {canViewBudget && <span>{budgetText(g.head.budgetByCurrency) || 'No budget'}</span>}
            </div>
          )}
          {g.rows.map((n) => {
            const amount = n.budgetByCurrency?.[currency] || 0;
            return (
              <div key={n.code} className={styles.overviewRow} data-budget={canViewBudget}>
                <div className={styles.overviewLabel} title={n.title}><b>{n.code}</b> {n.title}</div>
                {canViewBudget && <div className={styles.overviewBarCell}>
                  <div className={styles.budgetTrack} aria-hidden="true"><span style={{ width: `${(amount / max) * 100}%` }} /></div>
                  <span className={styles.overviewAmount}>{amount ? formatCurrency(amount, currency) : '—'}</span>
                </div>}
                <div className={styles.overviewStatus}>
                  <StatusBar counts={n.statusCounts || {}} total={n.activityCount} />
                  <span className={styles.muted}>{n.activityCount} activit{n.activityCount === 1 ? 'y' : 'ies'}</span>
                </div>
              </div>
            );
          })}
        </div>
      ))}
      <StatusLegend />
    </div>
  );
}
