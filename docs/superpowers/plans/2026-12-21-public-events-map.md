# Public events map Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Capture Uganda admin units on participant events and show published events on a public map.

**Architecture:** Bundled admin list + pure helpers (`lib/cleanCooking/adminUnits.js`), validation in `participantDomain`, a publish route, a public read-only API and page outside the staff area.

**Tech Stack:** Next.js 16, node-appwrite, react-leaflet, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-21-public-events-map-design.md`

## Global Constraints
- Public fields only: id, engagement type label, month (YYYY-MM), district, county, sub-county, lat, lon, total, female, male.
- Publish rights: `access.fullAccess`.
- Frame embedding for `/map/*` only: `frame-ancestors 'self' https://nrep.ug https://*.nrep.ug`.

## Review Focus
- Unpublished or unmapped events never appear in the public API.
- A sub-county code from another district is rejected (district comes from the code).
- Editing an old event without a place still saves.
- Unknown project code → 404, not an error page with details.
- Embedded page works inside nrep.ug but other sites are refused.

### Task 1: Admin units helpers
Files: `lib/cleanCooking/adminUnits.js`, `tests/cleanCookingAdminUnits.test.cjs`.
Produces: `REGIONS`, `districtsIn(regionCode)`, `countiesIn(districtCode)`, `subcountiesIn(countyCode)`, `placeOf(subcountyCode) → {region, district, county, subcounty, codes…, lat, lon} | null`, `districtByName(name)`.

### Task 2: Validation + schema
Files: `lib/cleanCooking/participantDomain.js` (subcountyCode/placeOther; `requirePlace` option on create), `schema.cjs`, `participants.js` (editable keys, omit nulls before schema apply), tests.

### Task 3: Publish route + public API
Files: `app/api/clean-cooking/[projectId]/participants/[eventId]/publish/route.js`, `app/api/public/map/[code]/route.js`, `lib/cleanCooking/publicMap.js` (pure `publicEvent(event)`), tests.

### Task 4: Screens
Files: `components/cleanCooking/PlaceSelect.js`, `ParticipantsPanel.js`, `app/map/[code]/page.js`, `components/publicMap/PublicEventsMap.js`, `next.config.js`.
Verify: `npm test`, `npx next build`, rendered screenshot of the public map with sample data.
