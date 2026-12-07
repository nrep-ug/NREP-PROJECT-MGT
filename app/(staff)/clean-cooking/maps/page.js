'use client';

/**
 * Printable Clean Cooking maps: /clean-cooking/maps
 *
 * Every map view on one page, one per printed sheet, each with a table of
 * the locations it shows, so a printout or PDF can be read without the app.
 * "Download PDF" opens the browser's print dialog: choose "Save as PDF".
 * Staff-only (the (staff) layout redirects anyone not signed in).
 */
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Spinner } from 'react-bootstrap';
import { ACCESS_RADIUS_KM, MAP_SITES } from '@/lib/cleanCooking/mapSites';
import { TRAINING_BY_LOCATION, TRAINING_SOURCE, summarizeTraining } from '@/lib/cleanCooking/trainingFigures';
import { EngagementTable, OverlapNote, SETTLEMENTS, overlapsFor } from '@/components/cleanCooking/CleanCookingMapCards';
import { HubKey, TrainingKey, metricValue } from '@/components/cleanCooking/mapKeys';
import styles from './maps.module.css';

const MAP_HEIGHT = 560;
const mapLoading = () => <div style={{ height: MAP_HEIGHT, display: 'grid', placeItems: 'center' }}><Spinner animation="border" size="sm" /></div>;
const SitesMap = dynamic(() => import('@/components/cleanCooking/SitesMap'), { ssr: false, loading: mapLoading });
const TrainingMap = dynamic(() => import('@/components/cleanCooking/TrainingMap'), { ssr: false, loading: mapLoading });

const fmt = (n) => Number(n || 0).toLocaleString('en-UG');
const TRAINING = summarizeTraining();
const TRAINING_MAX = Math.max(...TRAINING_BY_LOCATION.map((r) => metricValue(r, 'all')));

function Sheet({ number, title, subtitle, children }) {
  return (
    <section className={styles.sheet}>
      <h2 className={styles.sheetTitle}><span className={styles.num}>Map {number}</span>{title}</h2>
      {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      {children}
    </section>
  );
}

export default function CleanCookingMapsPrintPage() {
  const today = new Date().toLocaleDateString('en-UG', { day: 'numeric', month: 'long', year: 'numeric' });
  let n = 0;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Clean cooking maps</h1>
          <p className={styles.subtitle}>NREP · BCCeC · for internal decision guidance · printed {today}</p>
        </div>
        <div className={styles.actions}>
          <Link href="/clean-cooking" className="btn btn-sm btn-outline-secondary"><i className="bi bi-arrow-left me-1" />Back</Link>
          <button type="button" className={`btn btn-sm ${styles.primary}`} onClick={() => window.print()}>
            <i className="bi bi-file-earmark-pdf me-1" />Download PDF / Print
          </button>
        </div>
      </header>
      <p className={`${styles.hint} ${styles.noPrint}`}>
        Wait for the satellite images to load, then click <strong>Download PDF / Print</strong> and choose
        <strong> Save as PDF</strong> as the printer. Each map prints on its own landscape page with its locations listed.
      </p>

      <Sheet
        number={++n}
        title="Champion training"
        subtitle={`Number = people trained. ${TRAINING_SOURCE} · reported`}
      >
        <TrainingMap rows={TRAINING_BY_LOCATION} max={TRAINING_MAX} height={MAP_HEIGHT} />
        <TrainingKey metric="all" max={TRAINING_MAX} />
        <table className={styles.table}>
          <thead>
            <tr><th>Town</th><th className={styles.r}>Trained by NREP</th><th className={styles.r}>Trained by champions</th><th className={styles.r}>Total</th><th className={styles.r}>Trainings held</th><th>Map point (approx.)</th></tr>
          </thead>
          <tbody>
            {TRAINING_BY_LOCATION.map((r) => (
              <tr key={r.location}>
                <td>{r.location}</td>
                <td className={styles.r}>{fmt(r.trainedByNrep)}</td>
                <td className={styles.r}>{r.trainedByTots ? fmt(r.trainedByTots) : '—'}</td>
                <td className={styles.r}><strong>{fmt(r.trainedByNrep + (r.trainedByTots || 0))}</strong></td>
                <td className={styles.r}>{r.trainings ? fmt(r.trainings) : '—'}</td>
                <td>{r.lat.toFixed(4)}, {r.lng.toFixed(4)}</td>
              </tr>
            ))}
            <tr className={styles.total}>
              <td>Total</td>
              <td className={styles.r}>{fmt(TRAINING.trainedByNrep)}</td>
              <td className={styles.r}>{fmt(TRAINING.trainedByTots)}</td>
              <td className={styles.r}>{fmt(TRAINING.trainedByNrep + TRAINING.trainedByTots)}</td>
              <td className={styles.r}>{fmt(TRAINING.trainings)}</td>
              <td>Town centres; venues not recorded</td>
            </tr>
          </tbody>
        </table>
      </Sheet>

      <Sheet number={++n} title="Clean cooking hubs" subtitle={`${MAP_SITES.length} hubs in ${SETTLEMENTS.map((g) => g.settlement).join(' and ')}.`}>
        <SitesMap sites={MAP_SITES} mode="points" height={MAP_HEIGHT} />
        <HubKey />
        <table className={styles.table}>
          <thead><tr><th>Hub / site</th><th>Settlement</th><th>District</th><th>Coordinates</th><th>Plus code</th><th>Community engagements</th></tr></thead>
          <tbody>
            {MAP_SITES.map((s) => (
              <tr key={s.id}>
                <td>{s.name}</td><td>{s.settlement}</td><td>{s.district}</td>
                <td>{s.lat.toFixed(5)}, {s.lng.toFixed(5)}</td><td>{s.plusCode}</td>
                <td>{s.engagements.length ? s.engagements.join(', ') : 'Not reported yet'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Sheet>

      {SETTLEMENTS.map((g) => {
        const ids = g.sites.map((s) => s.id);
        return (
          <Sheet
            key={g.settlement}
            number={++n}
            title={`${g.settlement}: ${ACCESS_RADIUS_KM} km reach`}
            subtitle="Households inside a circle can reach that hub."
          >
            <SitesMap sites={MAP_SITES} mode="radius" radiusKm={ACCESS_RADIUS_KM} focus={ids} height={MAP_HEIGHT} />
            <HubKey radiusKm={ACCESS_RADIUS_KM} />
            <OverlapNote overlaps={overlapsFor(ids, ACCESS_RADIUS_KM)} />
            <EngagementTable sites={g.sites} />
          </Sheet>
        );
      })}
    </main>
  );
}
