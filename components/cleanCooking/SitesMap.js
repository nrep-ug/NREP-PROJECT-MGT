'use client';

/**
 * Leaflet map of clean cooking hubs/sites. Loaded only in the browser (see the
 * dynamic imports) because Leaflet needs `window`.
 *
 * mode="points"  — where the sites are in Uganda.
 * mode="radius"  — each site with its access radius, zoomed to a settlement.
 *                  Zoom in (or "Zoom to houses") to see the homesteads inside
 *                  each circle on the satellite imagery.
 */
import { useEffect, useMemo, useState } from 'react';
import { Circle, CircleMarker, Popup, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import { MapFrame, UGANDA_BOUNDS } from './MapKit';

const SECONDARY = '#14B8A6';
const PRIMARY = '#054653';
const HOUSE_ZOOM = 17;
// From this zoom the always-on labels hide, so they don't cover the houses.
const LABELS_HIDE_AT = 15.5;

const KM_PER_DEG_LAT = 111.32;

/** Bounds around a set of sites, padded by `padKm` on every side. */
function boundsAround(sites, padKm) {
  const lats = sites.map((s) => s.lat);
  const lngs = sites.map((s) => s.lng);
  const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const dLat = padKm / KM_PER_DEG_LAT;
  const dLng = padKm / (KM_PER_DEG_LAT * Math.cos((midLat * Math.PI) / 180));
  return [[Math.min(...lats) - dLat, Math.min(...lngs) - dLng], [Math.max(...lats) + dLat, Math.max(...lngs) + dLng]];
}

function FitTo({ bounds }) {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(bounds, { padding: [16, 16] });
  }, [map, bounds]);
  return null;
}

function useZoom() {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  return zoom;
}

const engagementText = (site) => (site.engagements?.length ? site.engagements.join(' · ') : 'Engagements not reported yet');

/** Label shown on hover (points map) and always (radius map, until zoomed in). */
function SiteLabel({ site }) {
  return (
    <div style={{ lineHeight: 1.3 }}>
      <div style={{ fontWeight: 700 }}>{site.name}</div>
      <div style={{ fontSize: 11, color: site.engagements?.length ? '#0F5132' : '#667982' }}>{engagementText(site)}</div>
    </div>
  );
}

function ZoomToHouses({ site }) {
  const map = useMap();
  return (
    <button
      type="button"
      className="btn btn-sm btn-outline-secondary mt-2"
      onClick={() => { map.closePopup(); map.flyTo([site.lat, site.lng], HOUSE_ZOOM); }}
    >
      <i className="bi bi-house-door me-1" />Zoom to houses
    </button>
  );
}

function SiteDetails({ site, radiusKm }) {
  return (
    <div style={{ minWidth: 190 }}>
      <div style={{ fontWeight: 700, color: PRIMARY }}>{site.name}</div>
      <div>{site.settlement} · {site.district} district</div>
      <div style={{ marginTop: 4 }}><strong>Community engagements:</strong> {engagementText(site)}</div>
      {site.note && <div style={{ marginTop: 4 }}>{site.note}</div>}
      <div style={{ marginTop: 4, color: '#667982', fontSize: 12 }}>
        {site.lat.toFixed(5)}, {site.lng.toFixed(5)} · {site.plusCode}
        {radiusKm ? <><br />Circle: {radiusKm} km access area</> : null}
      </div>
      <ZoomToHouses site={site} />
    </div>
  );
}

function Markers({ sites, mode, radiusKm }) {
  const zoom = useZoom();
  const permanent = mode === 'radius' && zoom < LABELS_HIDE_AT;
  return sites.map((s) => (
    <CircleMarker
      key={`${s.id}-${permanent ? 'p' : 'h'}`}
      center={[s.lat, s.lng]}
      radius={mode === 'points' ? 7 : 6}
      pathOptions={{ color: '#fff', weight: 2, fillColor: mode === 'points' ? SECONDARY : PRIMARY, fillOpacity: 1 }}
    >
      <Tooltip direction="top" offset={[0, -6]} permanent={permanent}><SiteLabel site={s} /></Tooltip>
      <Popup><SiteDetails site={s} radiusKm={mode === 'radius' ? radiusKm : null} /></Popup>
    </CircleMarker>
  ));
}

export default function SitesMap({ sites, mode = 'points', radiusKm = 2, focus = null, height }) {
  const bounds = useMemo(() => {
    if (mode === 'points') return UGANDA_BOUNDS;
    const shown = focus ? sites.filter((s) => focus.includes(s.id)) : sites;
    return boundsAround(shown.length ? shown : sites, radiusKm + 0.5);
  }, [mode, sites, focus, radiusKm]);

  return (
    <MapFrame bounds={bounds} refit={mode === 'points'} height={height}>
      <FitTo bounds={bounds} />
      {mode === 'radius' && sites.map((s) => (
        <Circle
          key={`${s.id}-area`}
          center={[s.lat, s.lng]}
          radius={radiusKm * 1000}
          interactive={false}
          pathOptions={{ color: SECONDARY, weight: 2, fillColor: SECONDARY, fillOpacity: 0.12 }}
        />
      ))}
      <Markers sites={sites} mode={mode} radiusKm={radiusKm} />
    </MapFrame>
  );
}
