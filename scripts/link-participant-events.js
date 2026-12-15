/**
 * Link participant-log events to logframe activities from a checked CSV.
 *
 * Input: a CSV with the columns "Event ID" and "Logframe code" (other
 * columns are ignored), e.g. the suggested-links file reviewed by M&E.
 * Rows with an empty code are skipped. Only the event's logframeCode is
 * written; numbers, dates and everything else stay as they are.
 *
 * Checks before writing: each event belongs to the project, and each code is
 * an activity (not an outcome or output) in the project's logframe.
 * Needs the logframeCode column: run `npm run schema:clean-cooking -- --apply` first.
 *
 * Usage:
 *   npm run participants:link -- --project=<projectId> --file=<links.csv>           # dry run
 *   npm run participants:link -- --project=<projectId> --file=<links.csv> --apply   # write
 */

require('dotenv').config({ path: '.env.local', quiet: true });

const fs = require('fs');
const Papa = require('papaparse');
const { Client, Databases, Query } = require('node-appwrite');
const { CLEAN_COOKING_COLLECTION_IDS: CC } = require('../lib/cleanCooking/schema.cjs');
const { LOGFRAME_COLLECTION_IDS: LF } = require('../lib/logframe/schema.cjs');

const arg = (name) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || '').split('=').slice(1).join('=');
const APPLY = process.argv.includes('--apply');
const PROJECT_ID = arg('project');
const FILE = arg('file');

if (!PROJECT_ID || !FILE) {
  console.error('Usage: npm run participants:link -- --project=<projectId> --file=<links.csv> [--apply]');
  process.exit(1);
}

const client = new Client()
  .setEndpoint(process.env.APPWRITE_ENDPOINT)
  .setProject(process.env.APPWRITE_PROJECT_ID)
  .setKey(process.env.APPWRITE_API_KEY);
const db = new Databases(client);
const DB = process.env.APPWRITE_DATABASE_ID;

async function listAll(collection, queries) {
  const out = [];
  let cursor = null;
  for (;;) {
    const page = await db.listDocuments(DB, collection, [...queries, Query.limit(100), ...(cursor ? [Query.cursorAfter(cursor)] : [])]);
    out.push(...page.documents);
    if (page.documents.length < 100) return out;
    cursor = page.documents.at(-1).$id;
  }
}

(async () => {
  const text = fs.readFileSync(FILE, 'utf8').replace(/^﻿/, '');
  const { data, errors } = Papa.parse(text, { header: true, skipEmptyLines: 'greedy' });
  if (errors.length) throw new Error(`The file could not be read: ${errors[0].message} (row ${errors[0].row})`);
  if (!data.length || !('Event ID' in data[0]) || !('Logframe code' in data[0])) throw new Error('The file needs the columns "Event ID" and "Logframe code".');

  const byProject = [Query.equal('projectId', PROJECT_ID)];
  const [events, items] = await Promise.all([listAll(CC.PARTICIPANT_EVENTS, byProject), listAll(LF.ITEMS, byProject)]);
  if (events.length && !('logframeCode' in events[0])) throw new Error('The logframeCode column is not set up yet. Run: npm run schema:clean-cooking -- --apply');
  const eventById = new Map(events.map((e) => [e.$id, e]));
  const activityCodes = new Map(items.filter((i) => i.level === 'activity').map((i) => [i.code, i.title]));

  const problems = [];
  const changes = [];
  let same = 0;
  let blank = 0;
  for (const [index, row] of data.entries()) {
    const id = String(row['Event ID'] || '').trim();
    const code = String(row['Logframe code'] || '').trim();
    const where = `Row ${index + 2}`;
    if (!code) { blank += 1; continue; }
    const event = eventById.get(id);
    if (!event) { problems.push(`${where}: event ${id || '(blank)'} is not in this project.`); continue; }
    if (!activityCodes.has(code)) { problems.push(`${where}: ${code} is not an activity in this project's logframe.`); continue; }
    if (event.logframeCode === code) { same += 1; continue; }
    changes.push({ event, code });
  }

  console.log(`${data.length} rows: ${changes.length} to link, ${same} already linked, ${blank} without a code, ${problems.length} problems.`);
  for (const p of problems) console.log(`  ! ${p}`);
  const byCode = {};
  for (const c of changes) byCode[c.code] = (byCode[c.code] || 0) + 1;
  for (const [code, n] of Object.entries(byCode).sort()) console.log(`  ${code} ${activityCodes.get(code).slice(0, 70)}: ${n}`);
  for (const c of changes.filter((x) => x.event.logframeCode)) console.log(`  changes ${c.event.$id}: ${c.event.logframeCode} → ${c.code}`);

  if (problems.length) { console.log('\nFix the problems in the file first; nothing was written.'); process.exit(1); }
  if (!APPLY) { console.log('\nDry run: nothing was written. Add --apply to save.'); return; }
  for (const c of changes) await db.updateDocument(DB, CC.PARTICIPANT_EVENTS, c.event.$id, { logframeCode: c.code });
  console.log(`\nLinked ${changes.length} events.`);
})().catch((e) => { console.error(e.message); process.exit(1); });
