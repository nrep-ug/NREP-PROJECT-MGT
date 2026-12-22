'use client';

/**
 * The one period choice for the Clean Cooking pages: a From and a To date,
 * each picked on the browser's own calendar. Either alone is enough (From →
 * today, project start → To). Older links with months or quarters still open.
 */
import { useMemo } from 'react';
import { Button, Form } from 'react-bootstrap';
import { monthOptions, rangeOf } from '@/lib/cleanCooking/period';
import styles from './CleanCooking.module.css';

const today = () => new Date().toISOString().slice(0, 10);
// Month periods (from older links) shown as their first and last day.
const firstDayOf = (s) => (s.length === 7 ? `${s}-01` : s);
const lastDayOf = (s) => (s.length === 7 ? new Date(Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)), 0)).toISOString().slice(0, 10) : s);

/** Shown on figures that have no dates, while a period is chosen. */
export function AllTimeTag({ period }) {
  if (!period) return null;
  return <span className={`${styles.pill} ${styles.pillMuted} ms-1`} title="These records have no dates, so the period doesn’t change them."><i className="bi bi-clock-history" />All time</span>;
}

/** Company sales records that only partly overlap the period, and so are left out. */
export function PartlyNote({ partly, className = '' }) {
  if (!partly?.records) return null;
  const fmt = (n) => n.toLocaleString('en-UG');
  return (
    <p className={`small text-muted mb-0 ${className}`}>
      <i className="bi bi-info-circle me-1" />
      {fmt(partly.records)} company record{partly.records === 1 ? '' : 's'} ({fmt(partly.quantity)} EPCs) left out: {partly.records === 1 ? 'it covers' : 'they cover'} a longer stretch than this period and can’t be split.
    </p>
  );
}

export default function PeriodPicker({ period, onChange, projectStart, undated = false }) {
  const months = useMemo(() => monthOptions(projectStart), [projectStart]);
  const minDay = `${months[0].value}-01`;
  const maxDay = today();
  const from = period ? firstDayOf(period.from) : '';
  const to = period ? lastDayOf(period.to) : '';

  // Half-typed dates are ignored; reversed dates are swapped.
  const change = (nextFrom, nextTo) => {
    if (!nextFrom && !nextTo) { onChange(null); return; }
    const next = rangeOf(nextFrom || minDay, nextTo || maxDay);
    if (next) onChange(next);
  };

  return (
    <div className={styles.periodBar}>
      <div className={`${styles.toolbarGroup} no-print`}>
        <span className={styles.periodLabel}><i className="bi bi-calendar3 me-1" />Period</span>
        <Form.Label htmlFor="cc-period-from" className="small text-muted mb-0">From</Form.Label>
        <Form.Control id="cc-period-from" type="date" size="sm" className={styles.periodDate} value={from} min={minDay} max={to || maxDay} onChange={(e) => change(e.target.value, to)} />
        <Form.Label htmlFor="cc-period-to" className="small text-muted mb-0">To</Form.Label>
        <Form.Control id="cc-period-to" type="date" size="sm" className={styles.periodDate} value={to} min={from || minDay} max={maxDay} onChange={(e) => change(from, e.target.value)} />
        {period
          ? <Button size="sm" variant="light" onClick={() => onChange(null)}><i className="bi bi-x-lg me-1" />Clear</Button>
          : <span className="small text-muted">All time</span>}
      </div>
      {undated && period && <div className="small text-muted no-print">This page always shows all time; the period doesn’t change it.</div>}
      <div className="d-none d-print-block fw-bold">Period: {period ? period.label : 'All time'}</div>
    </div>
  );
}
