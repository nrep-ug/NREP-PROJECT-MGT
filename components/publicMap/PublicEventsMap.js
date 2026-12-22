'use client';

/**
 * Public map of a project's published events (/map/<code>, no login).
 * Shows only what lib/cleanCooking/publicMap.js lets through.
 * embed: compact view for showing inside NREP's website.
 */
import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import styles from './PublicMap.module.css';

const PublicMapPins = dynamic(() => import('./PublicMapPins'), {
  ssr: false,
  loading: () => <div className={styles.mapLoading}>Loading the map…</div>,
});

const fmt = (n) => Number(n || 0).toLocaleString('en-UG');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthLabel = (m) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

export default function PublicEventsMap({ data, embed = false }) {
  const [year, setYear] = useState('');
  const [type, setType] = useState('');
  const [selected, setSelected] = useState(null);

  // Filter events, then rebuild the pins and totals from what is left.
  const pins = useMemo(() => data.pins
    .map((pin) => {
      const events = pin.events.filter((e) => (!year || e.month.startsWith(year)) && (!type || e.type === type));
      return { ...pin, events, people: events.reduce((s, e) => s + e.people, 0) };
    })
    .filter((pin) => pin.events.length), [data.pins, year, type]);
  const totals = useMemo(() => ({
    events: pins.reduce((s, p) => s + p.events.length, 0),
    people: pins.reduce((s, p) => s + p.people, 0),
    subcounties: pins.length,
    districts: new Set(pins.map((p) => p.district)).size,
  }), [pins]);
  const pin = pins.find((p) => p.subcountyCode === selected) || null;

  return (
    <div className={`${styles.page} ${embed ? styles.embed : ''}`}>
      {!embed && (
        <header className={styles.header}>
          <span className={styles.eyebrow}><i className="bi bi-geo-alt-fill" />NREP · {data.project.code}</span>
          <h1 className={styles.title}>Where we have reached people</h1>
          <p className={styles.subtitle}>{data.project.name}: events held across Uganda, by sub-county. Click a circle to see its events.</p>
        </header>
      )}

      <div className={styles.stats}>
        <div><strong>{fmt(totals.people)}</strong><span>people reached</span></div>
        <div><strong>{fmt(totals.events)}</strong><span>events</span></div>
        <div><strong>{fmt(totals.subcounties)}</strong><span>sub-counties</span></div>
        <div><strong>{fmt(totals.districts)}</strong><span>districts</span></div>
      </div>

      <div className={styles.filters}>
        <label>
          Year
          <select value={year} onChange={(e) => { setYear(e.target.value); setSelected(null); }}>
            <option value="">All years</option>
            {data.years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
        <label>
          Type of event
          <select value={type} onChange={(e) => { setType(e.target.value); setSelected(null); }}>
            <option value="">All types</option>
            {data.types.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>
      </div>

      <div className={styles.body}>
        <div className={styles.mapCol}>
          {pins.length
            ? <PublicMapPins pins={pins} selected={selected} onSelect={setSelected} height={embed ? 420 : 560} />
            : <div className={styles.mapLoading}>No events to show{year || type ? ' for this choice' : ' yet'}.</div>}
        </div>
        <aside className={styles.side} aria-live="polite">
          {pin ? (
            <>
              <h2 className={styles.sideTitle}>{pin.subcounty}</h2>
              <p className={styles.sideMeta}>{pin.county} county · {pin.district} · {pin.region} region</p>
              <p className={styles.sideMeta}><strong>{fmt(pin.people)}</strong> people at {pin.events.length} event{pin.events.length === 1 ? '' : 's'}</p>
              <ul className={styles.eventList}>
                {pin.events.map((e) => (
                  <li key={e.id}>
                    <div className={styles.eventType}>{e.typeLabel}</div>
                    <div className={styles.eventMeta}>
                      {monthLabel(e.month)} · {fmt(e.people)} people
                      {e.female !== null && e.male !== null ? ` (${fmt(e.female)} women, ${fmt(e.male)} men)` : ''}
                    </div>
                  </li>
                ))}
              </ul>
              <button type="button" className={styles.linkButton} onClick={() => setSelected(null)}>Show the biggest places</button>
            </>
          ) : (
            <>
              <h2 className={styles.sideTitle}>Places reached</h2>
              <ol className={styles.placeList}>
                {pins.slice(0, 8).map((p) => (
                  <li key={p.subcountyCode}>
                    <button type="button" onClick={() => setSelected(p.subcountyCode)}>
                      <span>{p.subcounty}<small>{p.district}</small></span>
                      <strong>{fmt(p.people)}</strong>
                    </button>
                  </li>
                ))}
              </ol>
            </>
          )}
        </aside>
      </div>

      <footer className={styles.footer}>
        Figures are people reached at events recorded by NREP. Boundaries: OCHA / UBOS (2020), CC BY-IGO 3.0. Map credits are shown on the map.
        {embed && <> · <a href={`/map/${String(data.project.code).toLowerCase()}`} target="_blank" rel="noopener noreferrer">Open the full map</a></>}
      </footer>
    </div>
  );
}
