# Public events map API

For developers building a public page (for example on nrep.ug) that shows
NREP's events on a map. No login, no key.

## Endpoint

```
GET https://projects.nrep.ug/api/public/map/{projectCode}
```

- `projectCode`: the project's short code, any capitalisation. Today: `BCCeC`.
  Other projects appear once their participant log is switched on.
- Readable from any website in the browser (CORS `*`). No cookies are sent or needed.
- Cached for 5 minutes. A newly published event can take up to 5 minutes to appear.
- Only events the project's quality assurance person has **published**, and that
  have an official sub-county, are returned. Nothing else in the participant log is public.

Responses:

| Status | Body |
|---|---|
| 200 | The map data (below). `pins` is an empty list until something is published. |
| 404 | `{ "error": "No public map with that name." }`: unknown code, or the project has no participant log. |
| 500 | `{ "error": "The map could not be loaded." }`: try again later. |

## The 200 response

```jsonc
{
  "project": { "code": "BCCeC", "name": "Behavioral Change Communication Project for E-cooking" },
  "totals": { "events": 3, "people": 2410, "subcounties": 2, "districts": 2 },
  "years": ["2026", "2025"],                       // newest first
  "types": [{ "value": "champions_training", "label": "Clean cooking champions training" }],  // event types present
  "pins": [                                         // one per sub-county, most people first
    {
      "subcountyCode": "UGA.001.023.001.001",
      "subcounty": "Kakooge",
      "county": "Buruli",
      "district": "Nakasongola",
      "region": "Central",
      "lat": 1.1557, "lon": 32.4312,                   // WGS84, the sub-county's label point
      "people": 1785,                               // sum of its events
      "events": [                                   // newest first
        {
          "id": "…",                                // stable id of the event
          "type": "champions_training",
          "typeLabel": "Clean cooking champions training",
          "month": "2026-12",                       // YYYY-MM; no exact dates are published
          "region": "Central", "district": "Nakasongola", "county": "Buruli",
          "subcounty": "Kakooge", "subcountyCode": "UGA.001.023.001.001",
          "lat": 1.1557, "lon": 32.4312,
          "people": 1785,                           // people reached
          "female": 900, "male": 885                // null when not recorded
        }
      ]
    }
  ],
  "source": "OCHA / UBOS Uganda subnational administrative boundaries (HDX cod-ab-uga, valid from 2020-08-24). …"
}
```

The example values are made up. The fields are exact.

Never included: names, venues, notes, phone numbers, who entered the event,
and refugee, disability or age figures.

## Credit

Show the boundary credit near the map:
"Boundaries: OCHA / UBOS (2020), CC BY-IGO 3.0." (the `source` field has the full text).

## Example (browser)

```js
const res = await fetch('https://projects.nrep.ug/api/public/map/BCCeC');
if (!res.ok) throw new Error((await res.json()).error);
const map = await res.json();
for (const pin of map.pins) {
  // e.g. Leaflet: radius grows with people reached
  L.circleMarker([pin.lat, pin.lon], { radius: 6 + 16 * Math.sqrt(pin.people / map.pins[0].people) })
    .bindTooltip(`${pin.subcounty}, ${pin.district}: ${pin.people.toLocaleString()} people`)
    .addTo(leafletMap);
}
```

Event types: awareness_outreach, champions_training, exhibition_demo, workshop_meeting, media, survey, other (use `typeLabel` for display).

To filter by year or type, filter `pin.events` by `month.slice(0, 4)` or `type`
and add up `people` again.

## No code needed

A ready-made map can be embedded on nrep.ug pages only:

```html
<iframe src="https://projects.nrep.ug/map/BCCeC?embed=1" width="100%" height="640" style="border:0" loading="lazy" title="NREP events map"></iframe>
```
