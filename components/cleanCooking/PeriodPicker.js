'use client';

/**
 * The one period choice for the Clean Cooking pages, picked on a calendar:
 * choose the year, then click a month (or two months for a range), a quarter,
 * the whole year or a financial year; or switch to Days and click exact dates.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'react-bootstrap';
import { dayGrid, MONTH_NAMES, monthOptions, rangeOf, yearChoices } from '@/lib/cleanCooking/period';
import styles from './CleanCooking.module.css';

const today = () => new Date().toISOString().slice(0, 10);
const shiftMonth = (month, by) => { const d = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + by, 1)); return d.toISOString().slice(0, 7); };
const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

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
  const firstMonth = months[0].value;
  const lastMonth = months[months.length - 1].value;
  const byDays = period?.from?.length === 10;
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(byDays ? 'days' : 'months');
  const [year, setYear] = useState(Number((period?.to || lastMonth).slice(0, 4)));
  const [shownMonth, setShownMonth] = useState((period?.to || today()).slice(0, 7));
  const [anchor, setAnchor] = useState(null); // first click of a range
  const box = useRef(null);

  // Close on a click outside or Escape.
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const toggle = () => {
    if (!open) {
      setView(byDays ? 'days' : 'months');
      setYear(Number((period?.to || lastMonth).slice(0, 4)));
      setShownMonth((period?.to || today()).slice(0, 7));
      setAnchor(null);
    }
    setOpen(!open);
  };
  const choose = (next, close = true) => { onChange(next); if (close) { setAnchor(null); setOpen(false); } };
  // One click picks that month or day; a second click makes it a range.
  const clickUnit = (unit) => {
    if (anchor && anchor.length === unit.length) choose(rangeOf(anchor, unit));
    else { setAnchor(unit); choose(rangeOf(unit, unit), false); }
  };

  const minDay = `${firstMonth}-01`;
  const maxDay = today();
  const years = [];
  for (let y = Number(firstMonth.slice(0, 4)); y <= Number(lastMonth.slice(0, 4)); y += 1) years.push(y);
  const monthOk = (m) => m >= firstMonth && m <= lastMonth;
  const periodOk = (p) => p && p.from.slice(0, 7) <= lastMonth && p.to.slice(0, 7) >= firstMonth;
  const inChosen = (unit) => period && unit.length === period.from.length && unit >= period.from && unit <= period.to;
  const quick = yearChoices(year);
  const cell = (unit, ok, text, extra = '') => (
    <button
      key={unit}
      type="button"
      disabled={!ok}
      className={`${styles.calCell} ${extra} ${inChosen(unit) ? styles.calInRange : ''} ${anchor === unit ? styles.calAnchor : ''}`}
      onClick={() => clickUnit(unit)}
      aria-pressed={Boolean(inChosen(unit))}
    >{text}</button>
  );

  return (
    <div className={styles.periodBar}>
      <div className={`${styles.toolbarGroup} no-print`} ref={box} style={{ position: 'relative' }}>
        <span className={styles.periodLabel}><i className="bi bi-calendar3 me-1" />Period</span>
        <button type="button" className={styles.periodButton} onClick={toggle} aria-expanded={open} aria-haspopup="dialog">
          <i className="bi bi-calendar-range" />
          <span>{period ? period.label : 'All time'}</span>
          <i className={`bi bi-chevron-${open ? 'up' : 'down'} ms-auto`} />
        </button>
        {period && <Button size="sm" variant="light" onClick={() => choose(null)}><i className="bi bi-x-lg me-1" />Clear</Button>}

        {open && (
          <div className={styles.calendar} role="dialog" aria-label="Choose a period">
            <div className={styles.calTabs}>
              <button type="button" className={view === 'months' ? styles.calTabOn : ''} onClick={() => { setView('months'); setAnchor(null); }}><i className="bi bi-calendar3 me-1" />Months &amp; years</button>
              <button type="button" className={view === 'days' ? styles.calTabOn : ''} onClick={() => { setView('days'); setAnchor(null); }}><i className="bi bi-calendar-day me-1" />Days</button>
            </div>

            {view === 'months' ? (
              <>
                <div className={styles.calNav}>
                  <button type="button" aria-label="Previous year" disabled={year <= years[0]} onClick={() => setYear(year - 1)}><i className="bi bi-chevron-left" /></button>
                  <select aria-label="Year" value={year} onChange={(e) => setYear(Number(e.target.value))}>
                    {years.map((y) => <option key={y} value={y}>{y}</option>)}
                  </select>
                  <button type="button" aria-label="Next year" disabled={year >= years[years.length - 1]} onClick={() => setYear(year + 1)}><i className="bi bi-chevron-right" /></button>
                </div>
                <div className={styles.calMonths}>
                  {MONTH_NAMES.map((name, i) => { const m = `${year}-${String(i + 1).padStart(2, '0')}`; return cell(m, monthOk(m), name); })}
                </div>
                <div className={styles.calQuickLabel}>Quarters</div>
                <div className={styles.calQuick}>
                  {quick.quarters.map((q) => <button key={q.short} type="button" disabled={!periodOk(q.period)} className={period?.value === q.period.value ? styles.calQuickOn : ''} title={q.period.label} onClick={() => choose(q.period)}>{q.short}</button>)}
                </div>
                <div className={styles.calQuickLabel}>Years</div>
                <div className={styles.calQuick}>
                  {quick.years.map((q) => <button key={q.short} type="button" disabled={!periodOk(q.period)} className={period?.value === q.period.value ? styles.calQuickOn : ''} title={q.period.label} onClick={() => choose(q.period)}>{q.short === 'Whole year' ? `All of ${year}` : q.short}</button>)}
                </div>
              </>
            ) : (
              <>
                <div className={styles.calNav}>
                  <button type="button" aria-label="Previous month" disabled={shownMonth <= firstMonth} onClick={() => setShownMonth(shiftMonth(shownMonth, -1))}><i className="bi bi-chevron-left" /></button>
                  <span className="fw-bold">{MONTH_NAMES[Number(shownMonth.slice(5, 7)) - 1]} {shownMonth.slice(0, 4)}</span>
                  <button type="button" aria-label="Next month" disabled={shownMonth >= lastMonth} onClick={() => setShownMonth(shiftMonth(shownMonth, 1))}><i className="bi bi-chevron-right" /></button>
                </div>
                <div className={styles.calDays}>
                  {WEEKDAYS.map((d) => <span key={d} className={styles.calWeekday}>{d}</span>)}
                  {dayGrid(shownMonth).flat().map((d, i) => (d ? cell(d, d >= minDay && d <= maxDay, Number(d.slice(8)), styles.calDay) : <span key={`b${i}`} />))}
                </div>
              </>
            )}

            <div className={styles.calFooter}>
              <span className="small text-muted">
                {anchor ? `Now click the last ${view === 'days' ? 'day' : 'month'} of the period, or close to keep ${period?.label}.` : `Click one ${view === 'days' ? 'day' : 'month'}, or two for a range.`}
              </span>
              <div className="d-flex gap-2">
                <Button size="sm" variant="light" onClick={() => choose(null)}>All time</Button>
                <Button size="sm" className={styles.primaryButton} onClick={() => { setAnchor(null); setOpen(false); }}>Done</Button>
              </div>
            </div>
          </div>
        )}
      </div>
      {undated && period && <div className="small text-muted no-print">This page always shows all time; the period doesn’t change it.</div>}
      <div className="d-none d-print-block fw-bold">Period: {period ? period.label : 'All time'}</div>
    </div>
  );
}
