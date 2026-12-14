'use client';

/**
 * The two map cards at the top of the Clean Cooking dashboard:
 *   1. Champion training: who was trained where (dropdown: all / NREP / champions).
 *   2. Clean cooking hubs: dropdowns for area (all, settlement, single hub)
 *      and reach (1, 2 or 5 km).
 * Keys sit under each map. "Print / PDF" opens /clean-cooking/maps.
 */
import { useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Form, Spinner } from 'react-bootstrap';
import { ACCESS_RADIUS_KM, MAP_SITES, overlappingSites, sitesBySettlement } from '@/lib/cleanCooking/mapSites';
import { TRAINING_BY_LOCATION, TRAINING_SOURCE } from '@/lib/cleanCooking/trainingFigures';
import SectionCard from '@/components/ui/SectionCard';
import { HubKey, REACH_OPTIONS, TRAINING_METRICS, TrainingKey, metricValue } from './mapKeys';
import { AllTimeTag } from './PeriodPicker';
import styles from './CleanCooking.module.css';

const mapLoading = () => <div className={styles.mapBox} style={{ display: 'grid', placeItems: 'center' }}><Spinner animation="border" size="sm" /></div>;
// Leaflet touches `window`, so the maps load in the browser only.
const SitesMap = dynamic(() => import('./SitesMap'), { ssr: false, loading: mapLoading });
const TrainingMap = dynamic(() => import('./TrainingMap'), { ssr: false, loading: mapLoading });

export const SETTLEMENTS = sitesBySettlement(MAP_SITES);
export const shortName = (site) => site.name.split(' (')[0];
const siteName = (id) => shortName(MAP_SITES.find((x) => x.id === id));

/** Hub pairs whose reach circles overlap, touching any of `siteIds`. */
export function overlapsFor(siteIds, radiusKm = ACCESS_RADIUS_KM) {
  return overlappingSites(MAP_SITES, radiusKm).filter((o) => siteIds.includes(o.a) || siteIds.includes(o.b));
}

/** Area dropdown value → the hubs it focuses on (null = all of Uganda). */
export function areaSites(area) {
  if (area.startsWith('settlement:')) return SETTLEMENTS.find((g) => g.settlement === area.slice(11))?.sites || [];
  if (area.startsWith('site:')) return MAP_SITES.filter((s) => s.id === area.slice(5));
  return null;
}

export function OverlapNote({ overlaps }) {
  if (!overlaps.length) return null;
  return (
    <p className="small text-muted mt-2 mb-0">
      <i className="bi bi-intersect me-1" />Shared reach: {overlaps.map((o) => `${siteName(o.a)}–${siteName(o.b)} (${o.km} km)`).join(', ')}
    </p>
  );
}

/** Community engagements, one row per hub in view. */
export function EngagementTable({ sites }) {
  return (
    <table className={`table table-sm mt-2 mb-0 ${styles.engagements}`}>
      <thead><tr><th>Hub</th><th>Community engagements</th></tr></thead>
      <tbody>
        {sites.map((s) => (
          <tr key={s.id}>
            <td className="fw-semibold text-nowrap">{shortName(s)}</td>
            <td>
              {s.engagements.length
                ? s.engagements.map((e) => <span key={e} className={`${styles.pill} me-1 mb-1`}>{e}</span>)
                : <span className="text-muted">Not reported yet</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const PrintLink = () => (
  <Link href="/clean-cooking/maps" target="_blank" className={`btn btn-sm ${styles.secondaryButton}`}>
    <i className="bi bi-printer me-1" />Print / PDF
  </Link>
);

export function TrainingMapCard({ registeredByDistrict, period }) {
  const [metric, setMetric] = useState('all');
  const max = Math.max(...TRAINING_BY_LOCATION.map((r) => metricValue(r, metric)));
  return (
    <SectionCard collapseId="map-training" title="Champion training" description={<>{TRAINING_SOURCE} · reported<AllTimeTag period={period} /></>} action={<PrintLink />}>
      <div className={styles.mapControls}>
        <Form.Select size="sm" value={metric} onChange={(e) => setMetric(e.target.value)} aria-label="Who was trained">
          {TRAINING_METRICS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
        </Form.Select>
      </div>
      <TrainingMap rows={TRAINING_BY_LOCATION} metric={metric} max={max} registeredByDistrict={registeredByDistrict} />
      <TrainingKey metric={metric} max={max} />
    </SectionCard>
  );
}

export function HubsMapCard({ period }) {
  const [area, setArea] = useState('all');
  const [reach, setReach] = useState(ACCESS_RADIUS_KM);
  const focus = areaSites(area);
  const focusIds = focus?.map((s) => s.id) || null;

  return (
    <SectionCard collapseId="map-hubs" title="Clean cooking hubs" description={<>Refugee settlements · internal decision guidance<AllTimeTag period={period} /></>} action={<PrintLink />}>
      <div className={styles.mapControls}>
        <Form.Select size="sm" value={area} onChange={(e) => setArea(e.target.value)} aria-label="Area">
          <option value="all">All hubs ({MAP_SITES.length})</option>
          <optgroup label="Settlement">
            {SETTLEMENTS.map((g) => <option key={g.settlement} value={`settlement:${g.settlement}`}>{g.settlement} ({g.sites.length})</option>)}
          </optgroup>
          <optgroup label="Single hub">
            {MAP_SITES.map((s) => <option key={s.id} value={`site:${s.id}`}>{shortName(s)}</option>)}
          </optgroup>
        </Form.Select>
        {focus && (
          <Form.Select size="sm" value={reach} onChange={(e) => setReach(Number(e.target.value))} aria-label="Reach" className={styles.reachSelect}>
            {REACH_OPTIONS.map((km) => <option key={km} value={km}>{km} km reach</option>)}
          </Form.Select>
        )}
      </div>
      {focus
        ? <SitesMap key="reach" sites={MAP_SITES} mode="radius" radiusKm={reach} focus={focusIds} />
        : <SitesMap key="all" sites={MAP_SITES} mode="points" />}
      <HubKey radiusKm={focus ? reach : null} />
      {focus && <OverlapNote overlaps={overlapsFor(focusIds, reach)} />}
      <EngagementTable sites={focus || MAP_SITES} />
    </SectionCard>
  );
}
