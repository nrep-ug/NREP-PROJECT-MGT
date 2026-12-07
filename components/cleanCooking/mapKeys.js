/**
 * Map keys (legends) shown under the maps, plus the sizing rules the training
 * map shares with its key. No Leaflet here, so it renders on the server too.
 */
import styles from './CleanCooking.module.css';

export const TRAINED_BLUE = '#1F6FB2';
export const TRAINED_GREEN = '#16A34A';
export const HUB_TEAL = '#14B8A6';
export const BORDER_YELLOW = '#FACC15';

export const TRAINING_METRICS = [
  { value: 'all', label: 'All trained' },
  { value: 'nrep', label: 'Trained by NREP (ToTs)' },
  { value: 'tots', label: 'Trained by champions' },
];

export const REACH_OPTIONS = [1, 2, 5];

/** The number a town shows for the chosen metric. */
export function metricValue(row, metric) {
  if (metric === 'nrep') return row.trainedByNrep || 0;
  if (metric === 'tots') return row.trainedByTots || 0;
  return (row.trainedByNrep || 0) + (row.trainedByTots || 0);
}

export const circleSize = (value, max) => Math.round(24 + 26 * Math.sqrt(value / Math.max(1, max)));

/** Three round numbers for the size scale, up to the biggest town. */
export function scaleSteps(max) {
  const nice = [10, 25, 50, 75, 100, 150, 200, 300, 500, 1000];
  const top = nice.find((n) => n >= max) || max;
  return [...new Set([Math.max(5, Math.round(top / 6 / 5) * 5), Math.round(top / 2 / 5) * 5, top])];
}

const Dot = ({ color }) => <span className={styles.keyDot} style={{ background: color }} />;
const Line = ({ color }) => <span className={styles.keyLine} style={{ background: color }} />;

export function TrainingKey({ metric, max }) {
  return (
    <div className={styles.mapKey}>
      {metric !== 'tots' && <span><Dot color={TRAINED_BLUE} />Trained by NREP</span>}
      {metric !== 'nrep' && <span><Dot color={TRAINED_GREEN} />Trained by champions</span>}
      <span className={styles.keyScale}>
        {scaleSteps(max).map((n) => {
          const s = Math.round(circleSize(n, max) * 0.6);
          return (
            <span key={n} className={styles.keyStep}>
              <span className={styles.keyCircle} style={{ width: s, height: s }} />{n}
            </span>
          );
        })}
        <span className="text-muted">people</span>
      </span>
      <span><Line color={BORDER_YELLOW} />Uganda border</span>
    </div>
  );
}

/** People-reached shading for the district reach map (light → dark teal). */
export const REACH_BANDS = [
  { min: 1, label: '1–100', color: '#CCFBF1' },
  { min: 101, label: '101–500', color: '#5EEAD4' },
  { min: 501, label: '501–1,000', color: '#14B8A6' },
  { min: 1001, label: '1,001–2,500', color: '#0F766E' },
  { min: 2501, label: '2,500+', color: '#054653' },
];
export const NOT_REACHED = '#E2E8EA';
export const reachColor = (people) => {
  if (!people) return NOT_REACHED;
  return [...REACH_BANDS].reverse().find((b) => people >= b.min).color;
};

export function ReachKey() {
  return (
    <div className={styles.mapKey}>
      <span className={styles.keyScale}>
        {REACH_BANDS.map((b) => (
          <span key={b.label} className={styles.keyStep}><Dot color={b.color} />{b.label}</span>
        ))}
        <span className="text-muted">people</span>
      </span>
      <span><Dot color={NOT_REACHED} />Not reached yet</span>
      <span><Line color={BORDER_YELLOW} />Uganda border</span>
    </div>
  );
}

export function HubKey({ radiusKm }) {
  return (
    <div className={styles.mapKey}>
      <span><Dot color={HUB_TEAL} />Hub</span>
      {radiusKm ? <span><span className={styles.keyRing} />{radiusKm} km reach</span> : null}
      <span><Line color={BORDER_YELLOW} />Uganda border</span>
    </div>
  );
}
