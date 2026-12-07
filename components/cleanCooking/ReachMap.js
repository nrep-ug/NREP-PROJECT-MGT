'use client';

/**
 * Districts reached, from the participant log. Each district is shaded by
 * the people reached there; districts not reached yet stay grey. Numbers
 * show on the districts from zoom 8 (they would overlap at country level);
 * hovering a district always shows its figures. Browser-only (Leaflet).
 */
import { useMemo, useState } from 'react';
import L from 'leaflet';
import { Marker, Polygon, Tooltip, useMapEvents } from 'react-leaflet';
import DISTRICTS from '@/lib/cleanCooking/ugandaDistricts.json';
import { placeOnDistricts } from '@/lib/cleanCooking/districtMatch';
import { MapFrame } from './MapKit';
import { ReachKey, reachColor } from './mapKeys';

const fmt = (n) => Number(n || 0).toLocaleString('en-UG');
const LABEL_ZOOM = 8;
const DISTRICT_NAMES = DISTRICTS.districts.map((d) => d.name);

/** Area-weighted centre of a district's largest polygon (outer ring). */
function labelPoint(polygons) {
  let best = null;
  for (const poly of polygons) {
    const ring = poly[0];
    let a = 0; let x = 0; let y = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
      a += f; x += (ring[j][0] + ring[i][0]) * f; y += (ring[j][1] + ring[i][1]) * f;
    }
    if (!best || Math.abs(a) > best.area) best = { area: Math.abs(a), point: [x / (3 * a), y / (3 * a)] };
  }
  return best.point;
}
const LABEL_AT = Object.fromEntries(DISTRICTS.districts.map((d) => [d.name, labelPoint(d.polygons)]));

const labelIcon = (people) => L.divIcon({
  className: '',
  iconSize: [0, 0],
  html: `<span style="position:absolute;transform:translate(-50%,-50%);white-space:nowrap;color:#fff;font:700 12px/1 system-ui,sans-serif;text-shadow:0 0 3px #000,0 0 2px #000">${fmt(people)}</span>`,
});

function ZoomWatch({ onZoom }) {
  const map = useMapEvents({ zoomend: () => onZoom(map.getZoom()) });
  return null;
}

/** rows: [{ district, people, events }] from summarizeParticipants().byDistrict */
export default function ReachMap({ rows, height }) {
  const [zoom, setZoom] = useState(0);
  const { reached, unplaced } = useMemo(() => placeOnDistricts(rows, DISTRICT_NAMES), [rows]);

  return (
    <>
    <MapFrame refit height={height}>
      <ZoomWatch onZoom={setZoom} />
      {DISTRICTS.districts.map((d) => {
        const r = reached.get(d.name);
        return (
          <Polygon
            key={`${d.name}-${r?.people || 0}`}
            positions={d.polygons}
            pathOptions={{
              color: r ? '#FFFFFF' : '#9AACB3',
              weight: r ? 1.2 : 0.6,
              fillColor: reachColor(r?.people),
              fillOpacity: r ? 0.85 : 0.35,
            }}
          >
            <Tooltip sticky>
              <div style={{ lineHeight: 1.45 }}>
                <div style={{ fontWeight: 700 }}>{d.name}</div>
                {r ? (
                  <>
                    <div><strong>{fmt(r.people)}</strong> people · {fmt(r.events)} event{r.events === 1 ? '' : 's'}</div>
                    {r.names.some((n) => n !== d.name) && <div style={{ color: '#667982' }}>Logged as {r.names.join(', ')}</div>}
                  </>
                ) : <div style={{ color: '#667982' }}>Not reached yet</div>}
              </div>
            </Tooltip>
          </Polygon>
        );
      })}
      {zoom >= LABEL_ZOOM && [...reached.entries()].map(([name, r]) => (
        <Marker key={`lbl-${name}`} position={LABEL_AT[name]} icon={labelIcon(r.people)} interactive={false} />
      ))}
    </MapFrame>
    <ReachKey />
    <div className="small text-muted mt-1">
      <strong>{fmt(reached.size)}</strong> of {fmt(DISTRICT_NAMES.length)} districts reached
      {unplaced.length > 0 && <> · not on the map (name not recognised): {unplaced.map((u) => `${u.district} (${fmt(u.people)})`).join(', ')}</>}
    </div>
    </>
  );
}
