#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * Move each project's approved total out of the project record (readable by
 * the whole organization) into the private pms_project_budgets table.
 *
 *   npm run budgets:move              (shows what would move)
 *   npm run budgets:move -- --apply
 *
 * Run it AFTER the new version of the app is live: older versions read the
 * total from the project record. Safe to run again.
 */
require('dotenv').config({ path: '.env.local' });
const { Client, Databases, Query } = require('node-appwrite');
const { PROJECT_BUDGETS_COLLECTION_ID: BUDGETS } = require('../lib/projectWork/schema.cjs');

const APPLY = process.argv.includes('--apply');
const DB_ID = process.env.APPWRITE_DATABASE_ID;
const PROJECTS = process.env.NEXT_PUBLIC_APPWRITE_COL_PROJECTS || 'pms_projects';

async function main() {
  const db = new Databases(new Client()
    .setEndpoint(process.env.APPWRITE_ENDPOINT)
    .setProject(process.env.APPWRITE_PROJECT_ID)
    .setKey(process.env.APPWRITE_API_KEY));
  const orNull = (promise) => promise.catch((e) => { if (e.code === 404) return null; throw e; });

  if (!await orNull(db.getCollection(DB_ID, BUDGETS))) {
    console.log('The private budgets table does not exist yet. Run first: npm run schema:logframe -- --apply');
    if (APPLY) { process.exitCode = 1; return; }
  }
  const projects = [];
  for (let cursor = null; ;) {
    const page = await db.listDocuments(DB_ID, PROJECTS, [Query.limit(100), ...(cursor ? [Query.cursorAfter(cursor)] : [])]);
    projects.push(...page.documents);
    if (page.documents.length < 100) break;
    cursor = page.documents.at(-1).$id;
  }
  for (const p of projects) {
    if (!p.budgetAmount) { console.log(`- ${p.code}: nothing on the record`); continue; }
    if (!APPLY) { console.log(`- ${p.code}: would move its total`); continue; }
    let row = await orNull(db.getDocument(DB_ID, BUDGETS, p.$id));
    if (!row) {
      await db.createDocument(DB_ID, BUDGETS, p.$id, { amount: p.budgetAmount, updatedBy: 'move' });
      row = await db.getDocument(DB_ID, BUDGETS, p.$id);
    }
    if (row.amount !== p.budgetAmount) {
      console.log(`! ${p.code}: the private table holds a different total, so nothing was changed. Save the right total in the app (Edit project).`);
      continue;
    }
    await db.updateDocument(DB_ID, PROJECTS, p.$id, { budgetAmount: 0 });
    console.log(`+ ${p.code}: moved`);
  }
  if (!APPLY) console.log('Nothing changed. Run again with --apply to move them.');
}

main().catch((error) => { console.error(error.message); process.exit(1); });
