'use client';

/**
 * The one period choice for the Clean Cooking pages: quarters (Jun–Aug
 * 2025), financial years, calendar years, or any run of months.
 */
import { useMemo, useState } from 'react';
import { Button, Form } from 'react-bootstrap';
import { monthOptions, parsePeriod, periodGroups } from '@/lib/cleanCooking/period';
import styles from './CleanCooking.module.css';

const CUSTOM = 'custom';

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
  const groups = useMemo(() => periodGroups(projectStart), [projectStart]);
  const months = useMemo(() => monthOptions(projectStart), [projectStart]);
  const [choosing, setChoosing] = useState(false);
  const ready = groups.some((g) => g.periods.some((p) => p.value === period?.value));
  const custom = choosing || Boolean(period && !ready);
  const from = period?.from || months[Math.max(0, months.length - 3)].value;
  const to = period?.to || months[months.length - 1].value;
  // A ready-made period can start or end outside the list (e.g. a quarter still running).
  const listed = (value) => (months.some((m) => m.value === value) ? months : [...months, { value, label: parsePeriod(`${value}..${value}`).label }].sort((a, b) => a.value.localeCompare(b.value)));

  const pick = (value) => {
    setChoosing(value === CUSTOM);
    onChange(value === CUSTOM ? parsePeriod(`${from}..${to}`) : parsePeriod(value));
  };
  const setMonths = (a, b) => { setChoosing(true); onChange(parsePeriod(a <= b ? `${a}..${b}` : `${b}..${a}`)); };

  return (
    <div className={styles.periodBar}>
      <div className={`${styles.toolbarGroup} no-print`}>
        <label htmlFor="cc-period" className={styles.periodLabel}><i className="bi bi-calendar3 me-1" />Period</label>
        <Form.Select id="cc-period" size="sm" value={custom ? CUSTOM : period?.value || ''} onChange={(e) => pick(e.target.value)} className={styles.periodSelect}>
          <option value="">All time</option>
          {groups.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.periods.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </optgroup>
          ))}
          <option value={CUSTOM}>Choose months…</option>
        </Form.Select>
        {custom && (
          <>
            <Form.Select size="sm" aria-label="From month" value={from} onChange={(e) => setMonths(e.target.value, to)} style={{ width: 'auto' }}>
              {listed(from).map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </Form.Select>
            <span className="small text-muted">to</span>
            <Form.Select size="sm" aria-label="To month" value={to} onChange={(e) => setMonths(from, e.target.value)} style={{ width: 'auto' }}>
              {listed(to).map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </Form.Select>
          </>
        )}
        {period && <Button size="sm" variant="light" onClick={() => pick('')}><i className="bi bi-x-lg me-1" />Clear</Button>}
      </div>
      {undated && period && <div className="small text-muted no-print">This page always shows all time; the period doesn’t change it.</div>}
      <div className="d-none d-print-block fw-bold">Period: {period ? period.label : 'All time'}</div>
    </div>
  );
}
