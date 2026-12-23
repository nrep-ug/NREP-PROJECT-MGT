'use client';

/**
 * A date picker dialog laid out like the phone's: "Select date", the chosen
 * date in large type, a pencil to type it instead, a month-and-year button
 * that opens a year list, ‹ › arrows, Monday-first weeks, Cancel and OK.
 *
 * Props: show, value ('YYYY-MM-DD' or ''), min, max ('YYYY-MM-DD'),
 * title, onCancel(), onOk(iso).
 */
import { useState } from 'react';
import { Modal } from 'react-bootstrap';
import { formatDay, isoOf, monthTitle, mondayWeeks, parseTypedDay, shiftMonth, yearsBetween } from '@/lib/calendarDays';
import styles from './DateDialog.module.css';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const todayIso = () => new Date().toISOString().slice(0, 10);
const monthKey = (iso) => iso.slice(0, 7);
const clamp = (iso, min, max) => (min && iso < min ? min : max && iso > max ? max : iso);
const partsOf = (iso) => ({ year: Number(iso.slice(0, 4)), month: Number(iso.slice(5, 7)) });

export default function DateDialog({ show, value = '', min = '', max = '', title = 'Select date', onCancel, onOk }) {
  const [draft, setDraft] = useState('');
  const [view, setView] = useState({ year: 2026, month: 1 });
  const [mode, setMode] = useState('days'); // days | years | type
  const [typed, setTyped] = useState('');
  const today = todayIso();

  const open = () => {
    const start = value || clamp(today, min, max);
    setDraft(value);
    setView(partsOf(start));
    setMode('days');
    setTyped(value ? formatTyped(value) : '');
  };

  const inRange = (iso) => (!min || iso >= min) && (!max || iso <= max);
  const viewKey = `${view.year}-${String(view.month).padStart(2, '0')}`;
  const canBack = !min || viewKey > monthKey(min);
  const canForward = !max || viewKey < monthKey(max);
  const move = (by) => setView((v) => shiftMonth(v.year, v.month, by));

  const typedIso = parseTypedDay(typed);
  const typedProblem = mode === 'type' && typed && (!typedIso ? 'Type the date as day/month/year, e.g. 26/01/2026.' : !inRange(typedIso) ? `Choose a date between ${formatDay(min)} and ${formatDay(max)}.` : '');
  const answer = mode === 'type' ? (typedIso && inRange(typedIso) ? typedIso : '') : draft;

  const pickYear = (year) => {
    // Keep the month, but stay inside the limits.
    const iso = clamp(isoOf(year, view.month, 1), min ? `${monthKey(min)}-01` : '', max ? `${monthKey(max)}-01` : '');
    setView(partsOf(iso));
    setMode('days');
  };

  return (
    <Modal show={show} onHide={onCancel} onEnter={open} centered dialogClassName={styles.dialog} contentClassName={styles.content} aria-labelledby="date-dialog-title">
      <div className={styles.head}>
        <div id="date-dialog-title" className={styles.kicker}>{title}</div>
        <div className={styles.headRow}>
          <div className={styles.big} aria-live="polite">{formatDay(answer) || 'No date'}</div>
          <button
            type="button"
            className={styles.iconButton}
            onClick={() => { if (mode === 'type') { if (typedIso && inRange(typedIso)) { setDraft(typedIso); setView(partsOf(typedIso)); } setMode('days'); } else { setTyped(draft ? formatTyped(draft) : ''); setMode('type'); } }}
            aria-label={mode === 'type' ? 'Pick on the calendar' : 'Type the date'}
            title={mode === 'type' ? 'Pick on the calendar' : 'Type the date'}
          >
            <i className={`bi ${mode === 'type' ? 'bi-calendar3' : 'bi-pencil-fill'}`} />
          </button>
        </div>
      </div>

      {mode === 'type' && (
        <div className={styles.typeArea}>
          <label htmlFor="date-dialog-typed" className={styles.typeLabel}>Date (day/month/year)</label>
          <input
            id="date-dialog-typed"
            className={styles.typeInput}
            inputMode="numeric"
            placeholder="DD/MM/YYYY"
            value={typed}
            autoFocus
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && answer) onOk(answer); }}
            aria-invalid={Boolean(typedProblem)}
          />
          {typedProblem && <div className={styles.typeError}>{typedProblem}</div>}
        </div>
      )}

      {mode !== 'type' && (
        <div className={styles.body}>
          <div className={styles.navRow}>
            <button type="button" className={styles.monthButton} onClick={() => setMode(mode === 'years' ? 'days' : 'years')} aria-expanded={mode === 'years'} aria-label={`${monthTitle(view.year, view.month)}, choose the year`}>
              {monthTitle(view.year, view.month)} <i className={`bi ${mode === 'years' ? 'bi-caret-up-fill' : 'bi-caret-down-fill'} ms-1`} />
            </button>
            {mode === 'days' && (
              <span className={styles.arrows}>
                <button type="button" className={styles.iconButton} onClick={() => move(-1)} disabled={!canBack} aria-label="Previous month"><i className="bi bi-chevron-left" /></button>
                <button type="button" className={styles.iconButton} onClick={() => move(1)} disabled={!canForward} aria-label="Next month"><i className="bi bi-chevron-right" /></button>
              </span>
            )}
          </div>

          {mode === 'years' ? (
            <div className={styles.years} role="listbox" aria-label="Year">
              {yearsBetween(min || `${view.year - 10}-01-01`, max || `${view.year + 10}-12-31`).map((y) => (
                <button key={y} type="button" role="option" aria-selected={y === view.year} className={`${styles.year} ${y === view.year ? styles.yearOn : ''}`} onClick={() => pickYear(y)}>{y}</button>
              ))}
            </div>
          ) : (
            <table className={styles.grid} role="grid" aria-label={monthTitle(view.year, view.month)}>
              <thead>
                <tr>{WEEKDAYS.map((d, i) => <th key={i} scope="col" abbr={WEEKDAY_NAMES[i]}>{d}</th>)}</tr>
              </thead>
              <tbody>
                {mondayWeeks(view.year, view.month).map((week, w) => (
                  <tr key={w}>
                    {week.map((day, i) => {
                      if (!day) return <td key={i} />;
                      const iso = isoOf(view.year, view.month, day);
                      const on = iso === draft;
                      return (
                        <td key={i}>
                          <button
                            type="button"
                            className={`${styles.day} ${on ? styles.dayOn : ''} ${iso === today && !on ? styles.dayToday : ''}`}
                            disabled={!inRange(iso)}
                            aria-pressed={on}
                            aria-label={formatDay(iso)}
                            onClick={() => setDraft(iso)}
                            onDoubleClick={() => onOk(iso)}
                          >
                            {day}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      <div className={styles.foot}>
        <button type="button" className={styles.textButton} onClick={onCancel}>Cancel</button>
        <button type="button" className={styles.textButton} onClick={() => onOk(answer)} disabled={!answer}>OK</button>
      </div>
    </Modal>
  );
}

/** '2026-01-26' → '26/01/2026' for the typing box. */
function formatTyped(iso) {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}
