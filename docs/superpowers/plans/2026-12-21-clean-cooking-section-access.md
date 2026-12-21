# Clean Cooking section access Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Team members see only the Clean Cooking Dashboard unless sections are assigned to them.

**Architecture:** Pure rules in `lib/cleanCooking/sectionAccess.js` (CJS, unit tested); `resolveProjectAccess` loads the person's record and exposes `sections`/`fullAccess`; `ccHandler` gains a `section` option; a new API + Team-tab card edit the ticks; screens filter sections.

**Tech Stack:** Next.js 16 app router, node-appwrite, react-bootstrap, TanStack Query, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-21-clean-cooking-section-access-design.md`

## Global Constraints
- Section keys: `participants`, `field`, `figures`, `sales`, `companies`, `champions`, `hubs`.
- Full access: org admin, org manager, project role owner / manager / lead.
- No record → `['participants']` if the person created participant events, else `[]`.
- Dashboard-only participant events keep only: `$id, projectId, activityDate, startDate, endDate, district, source, context, engagementType, audience, isExhibition, exhibitionDays, logframeCode, activityId` and every numeric count field.
- Teal colours (#054653 / #14B8A6); TanStack Query hooks.

## Review Focus
- A person with a record holding `[]` must NOT fall back to the day-one participant rule (saved "nothing" means nothing).
- Unknown section keys in a PUT are dropped, not stored.
- A lead cannot remove sections from an admin/owner/manager/lead (full access ignores records) — the card shows them as "All sections".
- `?section=champions` in the URL for a dashboard-only person falls back to the dashboard.
- Companies list stays readable for someone with only `sales` (the sales form needs it).

---

### Task 1: Rules + schema
**Files:** Create `lib/cleanCooking/sectionAccess.js`, `tests/cleanCookingSectionAccess.test.cjs`; Modify `lib/cleanCooking/schema.cjs` (collection `cc_section_access`: projectId string 36, accountId string 36, sections string[] size 32, updatedBy string 36; index projectId+accountId), `package.json` test list.
**Produces:** `SECTION_KEYS`, `SECTION_LABELS`, `FULL_ACCESS_ROLES`, `hasFullAccess({isAdmin,isManager}, projectRoles) → bool`, `sectionsFor({ full, record, hasEntered }) → string[]`, `cleanSections(list) → string[]`, `canUseSection(sections, key, { allowAlso }) → bool`, `dashboardEvent(event) → event`.
- [ ] Tests: full → all keys; record `[]` → `[]`; no record + hasEntered → `['participants']`; cleanSections drops unknown/dupes; dashboardEvent removes responsiblePerson/venue/description/eventName/reviewNotes/createdBy/updatedBy/enteredBy and keeps counts.
- [ ] Implement, run `node --test tests/cleanCookingSectionAccess.test.cjs` → pass.

### Task 2: Server enforcement
**Files:** Modify `lib/cleanCooking/service.js` (`resolveProjectAccess` → `sections`, `fullAccess`; `ccHandler` option `section` (string or string[]: any one allowed)); every route in `app/api/clean-cooking/[projectId]/**` per spec; participants GET strips events without `participants`.
- [ ] Map: champions*/account → champions; companies GET → companies|sales, companies writes → companies; field-reports* → field; hubs* → hubs; sales*, import → sales; market-figures writes (none today) n/a; participants*, data-owners → participants (GET participants open, stripped); status GET returns `sections`, `fullAccess`.
- [ ] `npx next build` compiles.

### Task 3: Assignment API + Team card
**Files:** Create `app/api/clean-cooking/[projectId]/section-access/route.js` (GET members × sections; PUT `{accountId, sections}`; full access only), `components/cleanCooking/SectionAccessCard.js`; Modify `hooks/useCleanCooking.js` (`useSectionAccess`, `useSaveSectionAccess`), `app/(staff)/projects/[id]/page.js` Team tab.
- [ ] Card lists members; full-access rows read "All sections"; others have ticks + Save per row.

### Task 4: Screens follow the ticks
**Files:** Modify `components/cleanCooking/CleanCookingTab.js`, `ParticipantLogTab.js`, `CleanCookingLauncher.js` / `app/api/clean-cooking/route.js` (participants launcher lists only projects with `participants`), `ActivityPeopleReached.js` (hide log link without access).
- [ ] Dashboard-only person: only Dashboard pill; unknown/forbidden `section` → dashboard.
- [ ] `npm test`, `npx next build`, render check.
