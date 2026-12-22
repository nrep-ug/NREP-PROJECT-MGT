/**
 * Server-only loader for the public events map (/map/<project code> and
 * /api/public/map/<code>). No login: it reads only events a lead has
 * published and returns them through publicMapData, which keeps the public
 * fields alone.
 */
import { adminDatabases, COLLECTIONS, DB_ID, Query } from '@/lib/appwriteAdmin';
import { ADMIN_UNITS_SOURCE } from './adminUnits';
import { publicMapData } from './publicMap';
import { CC, PARTICIPANT_MODULES, isModuleEnabled, listAll } from './service';

/** { project: { code, name }, pins, totals, years, types, source } or null when there is no such map. */
export async function loadPublicMap(code) {
  const wanted = String(code || '').trim().toLowerCase();
  if (!wanted || wanted.length > 40) return null;
  const projects = await adminDatabases.listDocuments(DB_ID, COLLECTIONS.PROJECTS, [Query.limit(200), Query.select(['$id', 'code', 'name'])]);
  const project = projects.documents.find((p) => String(p.code || '').toLowerCase() === wanted);
  if (!project || !(await isModuleEnabled(project.$id, PARTICIPANT_MODULES))) return null;
  let events = [];
  try {
    events = await listAll(CC.PARTICIPANT_EVENTS, [Query.equal('projectId', project.$id), Query.equal('publicMap', true)]);
  } catch (error) {
    // Before the public-map columns exist the query fails: nothing is published yet.
    if (error?.code !== 400 && error?.code !== 404) throw error;
  }
  return { project: { code: project.code, name: project.name }, ...publicMapData(events), source: ADMIN_UNITS_SOURCE };
}
