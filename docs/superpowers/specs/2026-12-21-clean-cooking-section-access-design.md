# Clean Cooking sections by assignment — short design

**Why.** Finance staff (e.g. the finance officer) are plain members of the BCCeC
team and could open every Clean Cooking section: participant records, champion
contacts, company sales. People should see only the aggregated **Dashboard**
unless a section has been assigned to them; once assigned they can see it and
work in it.

**Goals**
- Default for a team member: Clean Cooking Dashboard only (totals, charts, maps).
- Per-person ticks for the sections: Participant log, Field reports, Sales
  figures, Company sales, Companies, Champions, Hubs.
- A tick = see the section and work in it; existing rules still apply on top
  (e.g. edit only your own participant entries; deletes stay with owner/manager).
- Enforced on the server, not only hidden in the screen.

**Non-goals:** changing Finance, Logframe or other project tabs; redesigning
navigation (separate piece of work).

**Anti-goals:** field staff who log participants losing that ability on day one;
the dashboard leaking names, venues or contacts to dashboard-only people.

## Approaches considered
1. **Separate access records per person (chosen).** One record per project +
   person with the list of sections. Isolated from team roles, easy to audit.
2. Extra Appwrite team roles (e.g. `cc_participants`). No new table, but the
   team-role editor could overwrite them and they mix with project roles.
3. Hide sections in the screen only. Rejected: data stays reachable through the API.

## Rules
- **Everyone's sections:** admins, organisation managers, and the project's
  owner, manager or lead → every section.
- **Others:** the sections in their access record.
- **No record yet (day one):** Participant log if they have entered participant
  events before; otherwise nothing. Saving ticks creates the record, which then rules.
- **Who ticks:** admins and the project's owner, manager or lead, on the
  project's **Team** tab (card "Clean Cooking sections").

## Server
- New collection `cc_section_access` {projectId, accountId, sections[]},
  index on projectId (schema via `npm run schema:clean-cooking -- --apply`).
- `resolveProjectAccess` adds `sections` and `fullAccess`;
  `ccHandler(..., { section })` refuses (403) when the section is not assigned.
- Section per route: participants (+ data owners), field reports, figures
  (writes), sales (+ import), companies (read also allowed with sales),
  champions (+ account), hubs.
- Open to all members (aggregates only): status, summary, market-figures GET,
  districts GET.
- Participants GET without the section returns events reduced to the numbers
  the charts need (date, district, counts, category, source/context, type) —
  no names, venues, descriptions, notes or who entered them.
- `GET/PUT /api/clean-cooking/[projectId]/section-access` (full-access people).

## Screens
- Clean Cooking tab and People reached tab: only Dashboard + assigned sections.
- Team tab: table of members × section ticks, Save.
- Participant log launcher (sidebar): lists only projects where the person has
  the Participant log.

## Left to the builder
Exact layout of the ticks table; messages; test cases.
