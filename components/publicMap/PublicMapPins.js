'use client';

/** Leaflet layer for the public map: one circle per sub-county, sized by people reached. */
import { CircleMarker, Tooltip } from 'react-leaflet';
import { MapFrame } from '@/components/cleanCooking/MapKit';

const fmt = (n) => Number(n || 0).toLocaleString('en-UG');

export default function PublicMapPins({ pins, selected, onSelect, height }) {
  const max = Math.max(1, ...pins.map((p) => p.people));
  return (
    <MapFrame height={height}>
      {pins.map((pin) => {
        const active = pin.subcountyCode === selected;
        return (
          <CircleMarker
            key={pin.subcountyCode}
            center={[pin.lat, pin.lon]}
            radius={6 + 16 * Math.sqrt(pin.people / max)}
            pathOptions={{ color: active ? '#054653' : '#ffffff', weight: active ? 3 : 1.5, fillColor: active ? '#054653' : '#14B8A6', fillOpacity: 0.85 }}
            eventHandlers={{ click: () => onSelect(pin.subcountyCode) }}
          >
            <Tooltip direction="top" offset={[0, -6]}>
              <strong>{pin.subcounty}</strong>, {pin.district}<br />
              {fmt(pin.people)} people · {pin.events.length} event{pin.events.length === 1 ? '' : 's'}
            </Tooltip>
          </CircleMarker>
        );
      })}
    </MapFrame>
  );
}
