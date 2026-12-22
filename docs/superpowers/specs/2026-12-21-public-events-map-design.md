# Public map of participant-log events — design

**Why.** NREP wants the public to see where its events happen. Events need
administrative units precise enough to place them on a map: Uganda's region →
district → county → sub-county.

**Decisions (agreed 2026-12-21)**
- Form: Region → District → County → Sub-county dropdowns from the official list
  (OCHA/UBOS 2020: 4 regions, 135 districts, 203 counties, 1,520 sub-counties,
  `lib/cleanCooking/ugandaAdminUnits.json`, rebuilt by
  `scripts/build-uganda-admin-units.js`). New events need a sub-county, or
  "Not on the list" with the place typed (kept off the public map).
- Publishing: an event appears on the public map only after a lead ticks
  "Show on public map" (admins, project owner/manager/lead).
- Public page `/map/<project code>` (no login) + the same page embeddable on
  NREP's own sites (`?embed=1`, frame-ancestors nrep.ug / *.nrep.ug only).
- Public view: one pin per sub-county; each event shows type, month and year,
  district, sub-county, people reached (total, women, men). Never names,
  venues, notes, refugee/disability/age figures or who entered it.
- Older events keep their district; they stay off the public map until someone
  adds the sub-county.

**Anti-goals:** leaking personal or small-group data; test entries reaching the
public; a public endpoint that lists anything but published events.

## Approaches
1. **Sub-county label points (chosen).** One point per sub-county from the
   dataset; 180 KB list, pins clustered by sub-county. Precise enough, light.
2. Sub-county polygons shaded. ~40 MB source; too heavy for a public page.
3. GPS of the venue. Most precise, but exposes exact places (settlements,
   homes) and phones in the field often lack signal.

## Data
- `cc_participant_events` + `subcountyCode` (string 32), `placeOther`
  (string 120), `publicMap` (boolean, default false). The sub-county code
  contains county, district and region codes (UGA.001.001.001.001).
- The server sets `district` from the sub-county, so map and charts agree.

## Server
- `participantDomain` validates the place (code must exist; or `placeOther`).
- `PATCH participants/[eventId]/publish {publicMap}` — full access only;
  refused without `subcountyCode`.
- `GET /api/public/map/[code]` — no login; published events only, reduced to
  the public fields; cached 5 minutes.

## Screens
- Participant form: four linked selects + "Not on the list".
- Log table: place column shows sub-county, district; "Public map" switch for
  leads; Excel adds Region, County, Sub-county, On public map.
- Public page: header totals, year and type filters, Leaflet map with pins,
  list of events for the clicked sub-county, source credit.

## Change 2026-12-22: quality assurance publishes

- Publishing is no longer done by leads. Each project names its quality assurance person with a "Quality assurance" tick on the Team tab (stored as `publish` in that person's `cc_section_access` record; no schema change). Any team member can be ticked, leads included; a role alone never gives it.
- The tick opens the participant log. In the event popup, quality assurance gets "Save and publish" (needs an official sub-county) or, for a published event, "Save and take off the map". They may open and correct anyone's event.
- Only events quality assurance has published appear on /map/<code>.
- If anyone else edits a published event, it comes off the map until quality assurance publishes it again. Others see a read-only globe on published rows.
