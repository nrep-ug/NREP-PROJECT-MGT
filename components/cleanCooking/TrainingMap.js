'use client';

/**
 * Where clean cooking champions were trained, and what happened there.
 * Each town is a small pie: blue = trained by NREP (ToTs), green = trained by
 * those champions. Size grows with the total trained. Browser-only (Leaflet).
 */
import L from 'leaflet';
import { MapContainer, Marker, Popup, Tooltip } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { BaseLayers, UGANDA_BOUNDS } from './SitesMap';
import styles from './CleanCooking.module.css';

export const TRAINED_BLUE = '#1F6FB2';
export const TRAINED_GREEN = '#16A34A';
const fmt = (n) => Number(n || 0).toLocaleString('en-UG');

function pieIcon(row, maxTotal) {
  const total = row.trainedByNrep + (row.trainedByTots || 0);
  const size = Math.round(22 + 26 * Math.sqrt(total / Math.max(1, maxTotal)));
  const blueDeg = total ? (row.trainedByNrep / total) * 360 : 360;
  return L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:50%;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45);background:conic-gradient(${TRAINED_BLUE} 0 ${blueDeg}deg, ${TRAINED_GREEN} ${blueDeg}deg 360deg)"></div>`,
  });
}

/** The training activities at one location, used for hover and click. */
function TrainingDetails({ row, registered }) {
  return (
    <div style={{ lineHeight: 1.4, minWidth: 200 }}>
      <div style={{ fontWeight: 700 }}>{row.location}</div>
      <div><span style={{ color: TRAINED_BLUE, fontWeight: 700 }}>■</span> Trained by NREP (ToTs): <strong>{fmt(row.trainedByNrep)}</strong></div>
      <div>
        <span style={{ color: TRAINED_GREEN, fontWeight: 700 }}>■</span> Trained by champions:{' '}
        <strong>{row.trainedByTots ? fmt(row.trainedByTots) : 'none reported yet'}</strong>
      </div>
      <div>Community trainings held: <strong>{row.trainings ? fmt(row.trainings) : 'none reported yet'}</strong></div>
      {registered > 0 && <div>Champions registered in the system: <strong>{fmt(registered)}</strong></div>}
      <div style={{ fontSize: 11, color: '#667982', marginTop: 2 }}>Point = town centre (approximate)</div>
    </div>
  );
}

export default function TrainingMap({ rows, registeredByDistrict = {} }) {
  const maxTotal = Math.max(...rows.map((r) => r.trainedByNrep + (r.trainedByTots || 0)));
  return (
    <div className={styles.mapBox}>
      <MapContainer bounds={UGANDA_BOUNDS} scrollWheelZoom={false} style={{ height: '100%', width: '100%' }}>
        <BaseLayers />
        {rows.map((r) => (
          <Marker key={r.location} position={[r.lat, r.lng]} icon={pieIcon(r, maxTotal)}>
            <Tooltip direction="top" offset={[0, -10]}>
              <TrainingDetails row={r} registered={registeredByDistrict[r.location.toLowerCase()] || 0} />
            </Tooltip>
            <Popup>
              <TrainingDetails row={r} registered={registeredByDistrict[r.location.toLowerCase()] || 0} />
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
