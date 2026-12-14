#!/usr/bin/env node
/**
 * Load a logframe template CSV into a project, the same way the
 * Project → Logframe → Import screen does (items matched by code and
 * created or updated; indicators replaced).
 *
 *   npm run logframe:import -- --project=BCCeC --file="C:/path/BCCeC logframe import.csv"          (check only)
 *   npm run logframe:import -- --project=BCCeC --file="C:/path/BCCeC logframe import.csv" --apply  (save)
 *
 * --project takes the project code (e.g. BCCeC, P4FP) or its document id.
 * --remove-missing also deletes items whose code is no longer in the file.
 * Needs the logframe tables first: npm run schema:logframe -- --apply
 */
require('dotenv').config({ path: '.env.local' });
const fs = require('fs');
const Papa = require('papaparse');
const { Client, Databases, ID, Query } = require('node-appwrite');
const { planImport } = require('../lib/logframe/logframeDomain');
const { LOGFRAME_COLLECTION_IDS: LF } = require('../lib/logframe/schema.cjs');

const ITEM_FIELDS = [
  'code', 'parentCode', 'level', 'levelLabel', 'title', 'description', 'deliverable', 'partners', 'resources',
  'meansOfVerification', 'responsible', 'status', 'budgetAmount', 'budgetCurrency', 'plannedMonths', 'indicatorRefs', 'sortOrder',
];
const pick = (item) => Object.fromEntries(ITEM_FIELDS.map((k) => [k, item[k] ?? null]));
const sameItem = (a, b) => ITEM_FIELDS.every((k) => JSON.stringify(a[k] ?? null) === JSON.stringify(b[k] ?? null));

const arg = (name) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : null;
};
const APPLY = process.argv.includes('--apply');
const REMOVE_MISSING = process.argv.includes('--remove-missing');
const DB_ID = process.env.APPWRITE_DATABASE_ID;
const PROJECTS = process.env.NEXT_PUBLIC_APPWRITE_COL_PROJECTS || 'pms_projects';

async function listAll(db, collectionId, queries) {
  const out = [];
  let cursor = null;
  for (;;) {
    const page = await db.listDocuments(DB_ID, collectionId, [...queries, Query.limit(100), ...(cursor ? [Query.cursorAfter(cursor)] : [])]);
    out.push(...page.documents);
    if (page.documents.length < 100) return out;
    cursor = page.documents[page.documents.length - 1].$id;
  }
}

async function main() {
  const projectArg = arg('project');
  const file = arg('file');
  if (!projectArg || !file) {
    console.error('Usage: npm run logframe:import -- --project=BCCeC --file="path/to/file.csv" [--apply] [--remove-missing]');
    process.exit(1);
  }
  const db = new Databases(new Client()
    .setEndpoint(process.env.APPWRITE_ENDPOINT)
    .setProject(process.env.APPWRITE_PROJECT_ID)
    .setKey(process.env.APPWRITE_API_KEY));

  const byCode = await db.listDocuments(DB_ID, PROJECTS, [Query.equal('code', projectArg), Query.limit(2)]);
  let project = byCode.documents[0];
  if (byCode.total > 1) throw new Error(`More than one project has code ${projectArg}; pass the document id instead.`);
  if (!project) project = await db.getDocument(DB_ID, PROJECTS, projectArg).catch(() => null);
  if (!project) throw new Error(`No project with code or id "${projectArg}".`);
  console.log(`Project: ${project.code} (${project.$id})`);

  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  const rows = Papa.parse(text, { header: true, skipEmptyLines: 'greedy' }).data;

  let items = [];
  let indicators = [];
  let notDeployed = false;
  try {
    [items, indicators] = await Promise.all([
      listAll(db, LF.ITEMS, [Query.equal('projectId', project.$id)]),
      listAll(db, LF.INDICATORS, [Query.equal('projectId', project.$id)]),
    ]);
  } catch (error) {
    if (error?.code !== 404) throw error;
    notDeployed = true;
    console.log('Note: the logframe tables do not exist yet (run: npm run schema:logframe -- --apply). Checking the file only.');
  }

  const plan = planImport(rows, items);
  console.log('Check:', JSON.stringify(plan.counts));
  plan.warnings.forEach((w) => console.log('  warning:', w));
  plan.errors.forEach((e) => console.log('  ERROR:', e));
  if (plan.errors.length) { console.error('Nothing saved: fix the errors above.'); process.exit(1); }
  if (!APPLY) { console.log('Check only. Add --apply to save.'); return; }
  if (notDeployed) { console.error('Nothing saved: create the logframe tables first.'); process.exit(1); }

  const existing = new Map(items.map((it) => [it.code, it]));
  const source = `CSV: ${require('path').basename(file)}`.slice(0, 200);
  const saved = { created: 0, updated: 0, unchanged: 0, removed: 0, indicators: 0 };
  for (const item of plan.items) {
    const data = { ...pick(item), source, updatedBy: 'import-script' };
    const old = existing.get(item.code);
    if (!old) { await db.createDocument(DB_ID, LF.ITEMS, ID.unique(), { projectId: project.$id, ...data }); saved.created += 1; }
    else if (!sameItem(old, item)) { await db.updateDocument(DB_ID, LF.ITEMS, old.$id, data); saved.updated += 1; }
    else saved.unchanged += 1;
  }
  if (REMOVE_MISSING) {
    const keep = new Set(plan.items.map((it) => it.code));
    for (const old of items.filter((it) => !keep.has(it.code))) { await db.deleteDocument(DB_ID, LF.ITEMS, old.$id); saved.removed += 1; }
  }
  for (const old of indicators) await db.deleteDocument(DB_ID, LF.INDICATORS, old.$id);
  for (const ind of plan.indicators) {
    await db.createDocument(DB_ID, LF.INDICATORS, ID.unique(), {
      projectId: project.$id, itemCode: ind.itemCode, code: ind.code, statement: ind.statement, sortOrder: ind.sortOrder,
    });
    saved.indicators += 1;
  }
  console.log('Saved:', JSON.stringify(saved));
}

main().catch((error) => { console.error(error.message || error); process.exit(1); });
