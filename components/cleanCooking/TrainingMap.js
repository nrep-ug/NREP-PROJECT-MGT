'use client';

/**
 * Where clean cooking champions were trained. One circle per town, sized by
 * the chosen metric with the number on it. "All trained" shows a pie:
 * blue = trained by NREP (ToTs), green = trained by those champions.
 * The key lives under the map (mapKeys.js). Browser-only (Leaflet).
 */
import L from 'leaflet';
import { Marker, Popup, Tooltip } from 'react-leaflet';
import { MapFrame } from './MapKit';
import { TRAINED_BLUE, TRAINED_GREEN, circleSize, metricValue } from './mapKeys';

const fmt = (n) => Number(n || 0).toLocaleString('en-UG');

function circleIcon(row, metric, max) {
  const value = metricValue(row, metric);
  const size = circleSize(value, max);
  let fill;
  if (metric === 'nrep') fill = TRAINED_BLUE;
  else if (metric === 'tots') fill = TRAINED_GREEN;
  else {
    const blueDeg = value ? (row.trainedByNrep / value) * 360 : 360;
    fill = `conic-gradient(${TRAINED_BLUE} 0 ${blueDeg}deg, ${TRAINED_GREEN} ${blueDeg}deg 360deg)`;
  }
  return L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:50%;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45);background:${fill};display:flex;align-items:center;justify-content:center;-webkit-print-color-adjust:exact;print-color-adjust:exact">`
      + `<span style="color:#fff;font:700 ${size >= 36 ? 13 : 11}px/1 system-ui,sans-serif;text-shadow:0 0 3px #000,0 0 2px #000">${value}</span></div>`,
  });
}

function TrainingDetails({ row, registered }) {
  return (
    <div style={{ lineHeight: 1.45, minWidth: 190 }}>
      <div style={{ fontWeight: 700 }}>{row.location}</div>
      <div><span style={{ color: TRAINED_BLUE }}>●</span> By NREP: <strong>{fmt(row.trainedByNrep)}</strong></div>
      <div><span style={{ color: TRAINED_GREEN }}>●</span> By champions: <strong>{row.trainedByTots ? fmt(row.trainedByTots) : '—'}</strong></div>
      <div>Trainings held: <strong>{row.trainings ? fmt(row.trainings) : '—'}</strong></div>
      {registered > 0 && <div>Champions in system: <strong>{fmt(registered)}</strong></div>}
      <div style={{ fontSize: 11, color: '#667982' }}>Town centre (approx.)</div>
    </div>
  );
}

/** `max` is passed in so the map and its key use the same sizes. */
export default function TrainingMap({ rows, metric = 'all', max, registeredByDistrict = {}, height }) {
  const shown = rows.filter((r) => metricValue(r, metric) > 0);
  return (
    <MapFrame refit height={height}>
      {shown.map((r) => {
        const registered = registeredByDistrict[r.location.toLowerCase()] || 0;
        return (
          <Marker key={`${r.location}-${metric}`} position={[r.lat, r.lng]} icon={circleIcon(r, metric, max)}>
            <Tooltip direction="top" offset={[0, -12]}><TrainingDetails row={r} registered={registered} /></Tooltip>
            <Popup><TrainingDetails row={r} registered={registered} /></Popup>
          </Marker>
        );
      })}
    </MapFrame>
  );
}
