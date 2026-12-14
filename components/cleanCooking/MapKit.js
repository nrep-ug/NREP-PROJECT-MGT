'use client';

/**
 * Shared pieces for the Clean Cooking maps. Browser-only (Leaflet).
 *
 *  - Satellite base map (zoomable to house level), street map, place names.
 *  - Uganda drawn distinctly: bright border line, neighbouring countries dimmed.
 *  - Locked to Uganda: you cannot zoom out or pan beyond the country.
 *  - Scale bar and an expand (full screen) button. Keys sit under the map
 *    (mapKeys.js) so they never cover it.
 */
import { useEffect, useMemo } from 'react';
import L from 'leaflet';
import { LayersControl, MapContainer, Polygon, Polyline, ScaleControl, TileLayer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { UGANDA_BORDER, UGANDA_BOUNDS } from '@/lib/cleanCooking/ugandaBorder';
import styles from './CleanCooking.module.css';

export { UGANDA_BOUNDS };

const BORDER_COLOR = '#FACC15';
const WORLD = [[-89, -179], [89, -179], [89, 179], [-89, 179]];
// How far past the border you may pan (degrees), so edge towns aren't cramped.
const PAN_MARGIN = 0.35;
const PANNABLE = [
  [UGANDA_BOUNDS[0][0] - PAN_MARGIN, UGANDA_BOUNDS[0][1] - PAN_MARGIN],
  [UGANDA_BOUNDS[1][0] + PAN_MARGIN, UGANDA_BOUNDS[1][1] + PAN_MARGIN],
];

// crossOrigin: lets the map pictures be included in the PDF download.
export function BaseLayers() {
  return (
    <LayersControl position="topright">
      <LayersControl.BaseLayer checked name="Satellite">
        <TileLayer
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          crossOrigin="anonymous"
          attribution="Imagery &copy; Esri, Maxar, Earthstar Geographics"
          maxNativeZoom={18}
          maxZoom={20}
        />
      </LayersControl.BaseLayer>
      <LayersControl.BaseLayer name="Street map">
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          crossOrigin="anonymous"
          attribution="&copy; OpenStreetMap contributors"
          maxNativeZoom={19}
          maxZoom={20}
        />
      </LayersControl.BaseLayer>
      <LayersControl.Overlay checked name="Place names & borders">
        <TileLayer
          url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
          crossOrigin="anonymous"
          attribution="Labels &copy; Esri; border &copy; geoBoundaries/OSM"
          maxNativeZoom={18}
          maxZoom={20}
        />
      </LayersControl.Overlay>
    </LayersControl>
  );
}

/** Neighbouring countries dimmed, Uganda outlined in bright yellow. */
function UgandaFrame() {
  return (
    <>
      <Polygon
        positions={[WORLD, UGANDA_BORDER]}
        interactive={false}
        pathOptions={{ stroke: false, fillColor: '#0B1F26', fillOpacity: 0.55 }}
      />
      <Polyline positions={[...UGANDA_BORDER, UGANDA_BORDER[0]]} interactive={false} pathOptions={{ color: '#0B1F26', weight: 6, opacity: 0.7 }} />
      <Polyline positions={[...UGANDA_BORDER, UGANDA_BORDER[0]]} interactive={false} pathOptions={{ color: BORDER_COLOR, weight: 3, opacity: 1 }} />
    </>
  );
}

/**
 * Keeps the view on Uganda: no zooming out past the whole country, no panning
 * into neighbours. Re-fits to `bounds` when the map is resized (expand) if
 * `refit` is set.
 */
function LockToUganda({ bounds, refit }) {
  const map = useMap();
  useEffect(() => {
    const lock = () => {
      map.setMinZoom(map.getBoundsZoom(UGANDA_BOUNDS, false, L.point(8, 8)));
      if (refit) map.fitBounds(bounds, { padding: [8, 8] });
    };
    map.setMaxBounds(PANNABLE);
    lock();
    map.on('resize', lock);
    return () => { map.off('resize', lock); };
  }, [map, bounds, refit]);
  return null;
}

/** Native Leaflet button under the zoom buttons: expand the map to full screen. */
function ExpandControl({ expandedClass }) {
  const map = useMap();
  useEffect(() => {
    const box = map.getContainer().parentElement;
    let expanded = false;
    const Control = L.Control.extend({
      onAdd() {
        const bar = L.DomUtil.create('div', 'leaflet-bar');
        const a = L.DomUtil.create('a', '', bar);
        a.href = '#';
        a.setAttribute('role', 'button');
        const render = () => {
          a.title = expanded ? 'Exit full screen (Esc)' : 'Full screen';
          a.setAttribute('aria-label', a.title);
          a.innerHTML = `<i class="bi ${expanded ? 'bi-fullscreen-exit' : 'bi-arrows-fullscreen'}" style="font-size:14px;line-height:30px"></i>`;
        };
        const set = (value) => {
          expanded = value;
          box.classList.toggle(expandedClass, expanded);
          document.body.style.overflow = expanded ? 'hidden' : '';
          render();
          setTimeout(() => map.invalidateSize(), 50);
        };
        render();
        L.DomEvent.disableClickPropagation(bar);
        L.DomEvent.on(a, 'click', (e) => { L.DomEvent.preventDefault(e); set(!expanded); });
        this._onKey = (e) => { if (e.key === 'Escape' && expanded) set(false); };
        document.addEventListener('keydown', this._onKey);
        this._reset = () => { if (expanded) set(false); };
        return bar;
      },
      onRemove() {
        document.removeEventListener('keydown', this._onKey);
        this._reset?.();
      },
    });
    const control = new Control({ position: 'topleft' });
    control.addTo(map);
    return () => { control.remove(); };
  }, [map, expandedClass]);
  return null;
}

/**
 * MapContainer with everything above. `bounds` is the first view;
 * `refit` re-fits to it when the map is resized (country-wide maps).
 */
export function MapFrame({ bounds = UGANDA_BOUNDS, refit = false, height, children }) {
  const stableBounds = useMemo(() => bounds, [JSON.stringify(bounds)]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={styles.mapBox} style={height ? { height } : undefined}>
      <MapContainer
        bounds={stableBounds}
        boundsOptions={{ padding: [8, 8] }}
        maxBounds={PANNABLE}
        maxBoundsViscosity={1}
        zoomSnap={0.25}
        maxZoom={20}
        scrollWheelZoom={false}
        style={{ height: '100%', width: '100%' }}
      >
        <BaseLayers />
        <UgandaFrame />
        <LockToUganda bounds={stableBounds} refit={refit} />
        <ExpandControl expandedClass={styles.mapBoxExpanded} />
        <ScaleControl position="bottomright" imperial={false} />
        {children}
      </MapContainer>
    </div>
  );
}
