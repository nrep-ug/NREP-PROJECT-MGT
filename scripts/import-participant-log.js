/**
 * Import the Clean Cooking participant log (one record per event) into
 * cc_participant_events.
 *
 * Input: a JSON array of normalised rows (built outside the repo from the
 * KoBo export / cleaned sheet; it holds staff names, so never commit it).
 * Each row needs importKey (e.g. "kobo-<submission id>"), source,
 * engagementType, activityDate, district, total and the breakdown counts;
 * disabilityNo is optional and used only for checking; recordedOn (the KoBo
 * submission date, YYYY-MM-DD) and startDate/endDate (the event span) are
 * optional. Imported history is not linked to a project activity.
 *
 * Policy: reported numbers are never changed. A breakdown that doesn't add
 * up to the total is marked "not recorded" (so dashboards don't use it) and
 * the record is flagged "needs review" with a note saying what is wrong.
 * Re-running skips rows whose importKey already exists.
 *
 * --replace-source=<nrep|third_party>: the file is the new truth for that
 * source. Imported events of that source are updated from the file (matched
 * by importKey), new ones are added, and imported ones missing from the file
 * are deleted. Events entered or edited in the app are never touched.
 *
 * Usage:
 *   node scripts/import-participant-log.js --project=<projectId> --file=<rows.json>           # dry run
 *   node scripts/import-participant-log.js --project=<projectId> --file=<rows.json> --apply   # write
 *   ... --replace-source=third_party [--apply]
 */

require('dotenv').config({ path: '.env.local' });

const fs = require('fs');
const { Client, Databases, ID, Query } = require('node-appwrite');
const { CLEAN_COOKING_COLLECTION_IDS: CC } = require('../lib/cleanCooking/schema.cjs');
const { validateParticipantEvent } = require('../lib/cleanCooking/participantDomain');

const arg = (name) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || '').split('=').slice(1).join('=');
const APPLY = process.argv.includes('--apply');
const PROJECT_ID = arg('project');
const FILE = arg('file');
const REPLACE = arg('replace-source');
const DB_ID = process.env.APPWRITE_DATABASE_ID;
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));

/** Import policy applied to one row → { record, problems } (pure, no I/O). */
function prepare(row) {
  const notes = [];
  const notRecorded = new Set(row.notRecorded || []);
  row = { ...row };

  const dy = row.disabilityYes;
  const dn = row.disabilityNo;
  if ((dy === null || dy === undefined || dy === 0) && (dn === null || dn === undefined || dn === 0)) {
    notRecorded.add('disability');
    notes.push('Disability was not recorded.');
  } else if (dn !== null && dn !== undefined && (dy || 0) + dn !== row.total) {
    notRecorded.add('disability');
    notes.push(`Disability yes (${dy || 0}) + no (${dn}) = ${(dy || 0) + dn}, not ${row.total}.`);
  }

  // A refugee men/women split that doesn't match the refugee count is dropped
  // on its own; the nationality totals can still be used.
  if ((row.maleRefugee ?? null) !== null && (row.maleRefugee || 0) + (row.femaleRefugee || 0) !== (row.refugee || 0)) {
    notes.push(`Refugee men (${row.maleRefugee}) + women (${row.femaleRefugee || 0}) ≠ refugees (${row.refugee || 0}); split left out.`);
    row.maleRefugee = null;
    row.femaleRefugee = null;
  }

  // Event span: kept only when it is valid and contains the activity date
  // (otherwise it is usually the date the form was filled in).
  if (row.startDate || row.endDate) {
    const ok = isDate(row.startDate) && isDate(row.endDate) && row.startDate <= row.endDate
      && row.activityDate >= row.startDate && row.activityDate <= row.endDate;
    if (!ok) {
      notes.push(`Event start/end (${row.startDate || '?'} – ${row.endDate || '?'}) don't include the activity date (${row.activityDate}); left out.`);
      row.startDate = null;
      row.endDate = null;
    }
  }

  const first = validateParticipantEvent({ ...row, notRecorded: [...notRecorded] }, { strict: false });
  for (const issue of first.issues) {
    notRecorded.add(issue.group);
    notes.push(issue.message);
  }
  const { record } = validateParticipantEvent({ ...row, notRecorded: [...notRecorded] }, { strict: false });
  // Links to logframe activities are made in the app; a re-import must not clear them.
  delete record.logframeCode;
  if (row.ageSplitEstimated) notes.push('18–24 / 25–35 split estimated from “below 35” (38% / 62%).');
  const problems = notes.filter((n) => !n.startsWith('18–24'));
  return {
    record: {
      ...record,
      importKey: String(row.importKey).slice(0, 64),
      recordedOn: isDate(String(row.recordedOn || '').slice(0, 10)) ? String(row.recordedOn).slice(0, 10) : null,
      reviewStatus: problems.length ? 'needs_review' : 'ok',
      reviewNotes: notes.length ? notes.join(' ').slice(0, 1000) : null,
    },
    problems,
  };
}

async function listProjectEvents(db) {
  const all = [];
  let cursor = null;
  for (;;) {
    const page = await db.listDocuments(DB_ID, CC.PARTICIPANT_EVENTS, [
      Query.equal('projectId', PROJECT_ID), Query.limit(100), ...(cursor ? [Query.cursorAfter(cursor)] : []),
    ]);
    all.push(...page.documents);
    if (page.documents.length < 100) break;
    cursor = page.documents[page.documents.length - 1].$id;
  }
  return all;
}

const label = (r) => `${r.activityDate} ${r.district} (${r.total})`;

async function main() {
  if (!PROJECT_ID || !FILE || (REPLACE && !['nrep', 'third_party'].includes(REPLACE))) {
    console.error('Usage: node scripts/import-participant-log.js --project=<projectId> --file=<rows.json> [--replace-source=nrep|third_party] [--apply]');
    process.exit(1);
  }
  const rows = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (REPLACE && rows.some((r) => r.source !== REPLACE)) {
    console.error(`--replace-source=${REPLACE}: every row in the file must have source "${REPLACE}".`);
    process.exit(1);
  }
  const db = new Databases(new Client()
    .setEndpoint(process.env.APPWRITE_ENDPOINT)
    .setProject(process.env.APPWRITE_PROJECT_ID)
    .setKey(process.env.APPWRITE_API_KEY));

  const existing = await listProjectEvents(db);
  const byKey = new Map(existing.filter((d) => d.importKey).map((d) => [d.importKey, d]));
  // Only imported records nobody has edited in the app may be replaced or deleted.
  const replaceable = (d) => d.createdBy === 'import' && d.updatedBy === 'import';

  const totals = { nrep: 0, third_party: 0 };
  const plan = { create: 0, update: 0, skip: 0, keptEdited: 0, remove: 0, flagged: 0 };
  const fileKeys = new Set();
  for (const row of rows) {
    const { record, problems } = prepare(row);
    fileKeys.add(record.importKey);
    const found = byKey.get(record.importKey);
    if (found && !REPLACE) { plan.skip += 1; continue; }
    if (found && !replaceable(found)) {
      plan.keptEdited += 1;
      console.log(`  kept (edited in the app): ${label(found)}`);
      totals[found.source] += found.total;
      continue;
    }
    totals[record.source] += record.total;
    if (problems.length) {
      plan.flagged += 1;
      console.log(`  needs review: ${label(record)} — ${problems.join(' ')}`);
    }
    if (found) {
      plan.update += 1;
      if (APPLY) await db.updateDocument(DB_ID, CC.PARTICIPANT_EVENTS, found.$id, { ...record, updatedBy: 'import' });
    } else {
      plan.create += 1;
      if (APPLY) await db.createDocument(DB_ID, CC.PARTICIPANT_EVENTS, ID.unique(), { projectId: PROJECT_ID, ...record, createdBy: 'import', updatedBy: 'import' });
    }
  }

  if (REPLACE) {
    for (const d of existing.filter((e) => e.source === REPLACE && !fileKeys.has(e.importKey))) {
      if (!replaceable(d)) {
        plan.keptEdited += 1;
        totals[d.source] += d.total;
        console.log(`  kept (entered or edited in the app): ${label(d)}`);
        continue;
      }
      plan.remove += 1;
      console.log(`  remove (not in the new file): ${label(d)} ${d.eventName || ''}`);
      if (APPLY) await db.deleteDocument(DB_ID, CC.PARTICIPANT_EVENTS, d.$id);
    }
    const other = REPLACE === 'nrep' ? 'third_party' : 'nrep';
    totals[other] = existing.filter((e) => e.source === other).reduce((n, e) => n + e.total, 0);
  }

  const verb = APPLY ? '' : 'would be ';
  console.log(`\n${plan.create} ${verb}added · ${plan.update} ${verb}updated · ${plan.remove} ${verb}removed · ${plan.skip} already there · ${plan.keptEdited} kept (app edits). ${plan.flagged} flagged for review.`);
  if (REPLACE) console.log(`People reached afterwards: NREP ${totals.nrep.toLocaleString()} · partner events ${totals.third_party.toLocaleString()}`);
  else console.log(`People in this import: NREP ${totals.nrep.toLocaleString()} · partner events ${totals.third_party.toLocaleString()}`);
  if (!APPLY) console.log('Dry run only. Add --apply to write.');
}

if (require.main === module) main().catch((error) => { console.error(error.message); process.exit(1); });
module.exports = { prepare };
