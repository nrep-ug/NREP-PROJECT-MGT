import { NextResponse } from 'next/server';
import { adminDatabases, adminTeams, COLLECTIONS, DB_ID, Query } from '@/lib/appwriteAdmin';
import { apiErrorResponse, HttpError, requireAuthenticatedContext } from '@/lib/serverAuth';
import { canContributeWith } from '@/lib/projectActivities';
import { CLEAN_COOKING_COLLECTION_IDS, CLEAN_COOKING_MODULE_KEY, PARTICIPANT_LOG_MODULE_KEY } from './schema.cjs';
import { canPublish, canUseSection, hasFullAccess, sectionsFor } from './sectionAccess';

export const CC = CLEAN_COOKING_COLLECTION_IDS;
export { HttpError };

export const WRITE_ROLES = ['owner', 'manager', 'lead', 'contributor'];
const MANAGE_ROLES = ['owner', 'manager'];

/** Page through every document matching the queries (Appwrite caps pages at 100). */
export async function listAll(collectionId, queries = []) {
  const documents = [];
  let cursor = null;
  for (;;) {
    const page = await adminDatabases.listDocuments(DB_ID, collectionId, [
      ...queries,
      Query.limit(100),
      ...(cursor ? [Query.cursorAfter(cursor)] : []),
    ]);
    documents.push(...page.documents);
    if (page.documents.length < 100) break;
    cursor = page.documents[page.documents.length - 1].$id;
  }
  return documents;
}

export async function isModuleEnabled(projectId, moduleKeys = [CLEAN_COOKING_MODULE_KEY]) {
  try {
    const result = await adminDatabases.listDocuments(DB_ID, CC.PROJECT_MODULES, [
      Query.equal('projectId', projectId),
      Query.equal('moduleKey', moduleKeys),
      Query.limit(10),
    ]);
    return result.documents.some((d) => d.enabled);
  } catch (error) {
    // Collection not deployed yet → module simply not available.
    if (error?.code === 404) return false;
    throw error;
  }
}

/**
 * Resolve the caller's Clean Cooking permissions on one project.
 * Identity comes only from the verified JWT context.
 *  - read:   org admin/manager, or any project team member except client_rep
 *  - contribute: org admin/manager, or any project team member except viewers
 *            and client_rep (fill in the participant log, edit own entries)
 *  - write:  org admin/manager, or project owner/manager/lead/contributor
 *  - manage: org admin, or project owner/manager (deletes, enabling module)
 *  - sections: the Clean Cooking sections the person may open beyond the
 *            dashboard (lib/cleanCooking/sectionAccess.js); fullAccess = all of them
 */
export async function resolveProjectAccess(context, projectId) {
  let project;
  try {
    project = await adminDatabases.getDocument(DB_ID, COLLECTIONS.PROJECTS, projectId);
  } catch (error) {
    if (error?.code === 404) throw new HttpError(404, 'Project not found.', 'NOT_FOUND');
    throw error;
  }
  if (project.organizationId !== context.organizationId) {
    throw new HttpError(403, 'This project belongs to another organization.', 'FORBIDDEN');
  }

  let projectRoles = [];
  if (project.projectTeamId) {
    try {
      const memberships = await adminTeams.listMemberships(project.projectTeamId, [
        Query.equal('userId', context.accountId),
        Query.limit(1),
      ]);
      projectRoles = memberships.memberships[0]?.roles || [];
    } catch (error) {
      if (error?.code !== 404) throw error;
    }
  }

  const isOrgLead = context.isAdmin || context.isManager;
  const isMember = projectRoles.length > 0 && !projectRoles.every((r) => r === 'client_rep');
  const fullAccess = hasFullAccess(context, projectRoles);
  const assigned = await loadAssignedSections(projectId, context.accountId, fullAccess);
  return {
    project,
    projectRoles,
    fullAccess,
    sections: assigned.sections,
    // Quality assurance: publishes participant-log events to the public map.
    canPublish: assigned.canPublish,
    canRead: isOrgLead || isMember,
    canContribute: isOrgLead || canContributeWith(projectRoles),
    canWrite: isOrgLead || projectRoles.some((r) => WRITE_ROLES.includes(r)),
    canManage: context.isAdmin || projectRoles.some((r) => MANAGE_ROLES.includes(r)),
  };
}

/**
 * A team member's sections (their saved record, or the day-one rule) and
 * whether their record carries the quality-assurance (publish) tick.
 * People with full access have every section, but publish only with the tick.
 */
async function loadAssignedSections(projectId, accountId, full = false) {
  const notThere = (error) => { if (error?.code === 404) return { documents: [] }; throw error; };
  const saved = await adminDatabases.listDocuments(DB_ID, CC.SECTION_ACCESS, [
    Query.equal('projectId', projectId), Query.equal('accountId', accountId), Query.limit(1),
  ]).catch(notThere);
  const record = saved.documents[0] || null;
  if (full || record) return { sections: sectionsFor({ full, record }), canPublish: canPublish(record) };
  const entered = await adminDatabases.listDocuments(DB_ID, CC.PARTICIPANT_EVENTS, [
    Query.equal('projectId', projectId), Query.equal('createdBy', accountId), Query.limit(1),
  ]).catch(notThere);
  return { sections: sectionsFor({ hasEntered: entered.documents.length > 0 }), canPublish: false };
}

/**
 * Wrap a Clean Cooking route handler: authenticate, resolve project access,
 * require the module to be enabled and the given permission, map errors.
 *
 * @param {'read'|'contribute'|'write'|'manage'} need
 * @param {{ requireEnabled?: boolean, status?: number, modules?: string[], section?: string|string[] }} options
 *   section: the Clean Cooking section(s) the route belongs to; the caller must
 *   have one of them. Someone assigned a section may also add and edit in it
 *   ('write'); deleting ('manage') stays with the project's owner/manager.
 */
export function ccHandler(need, handler, { requireEnabled = true, status = 200, modules = [CLEAN_COOKING_MODULE_KEY], section = null } = {}) {
  return async (request, routeContext) => {
    try {
      const context = await requireAuthenticatedContext(request);
      const params = await routeContext.params;
      const access = await resolveProjectAccess(context, params.projectId);
      const assigned = canUseSection(access.sections, section);
      const writes = access.canWrite || Boolean(section && assigned && access.canContribute);
      const allowed = need === 'read' ? access.canRead : need === 'contribute' ? access.canContribute : need === 'write' ? writes : access.canManage;
      if (!allowed) {
        throw new HttpError(403, 'You do not have permission for this Clean Cooking action.', 'FORBIDDEN');
      }
      if (!assigned) {
        throw new HttpError(403, 'This Clean Cooking section has not been assigned to you. Ask the project lead to give you access.', 'SECTION_NOT_ASSIGNED');
      }
      if (requireEnabled && !(await isModuleEnabled(params.projectId, modules))) {
        throw new HttpError(404, 'Clean Cooking is not enabled for this project.', 'MODULE_DISABLED');
      }
      const result = await handler({ request, context, params, access });
      if (result instanceof NextResponse) return result;
      return NextResponse.json(result, { status });
    } catch (error) {
      const response = apiErrorResponse(error);
      if (response.status >= 500) console.error('[Clean Cooking API]', error);
      if (error?.code === 409 && !(error instanceof HttpError)) {
        return NextResponse.json({ error: 'A record with the same name already exists.' }, { status: 409 });
      }
      return NextResponse.json(response.body, { status: response.status });
    }
  };
}

export async function readBody(request) {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, 'Request body must be valid JSON.', 'INVALID_JSON');
  }
}

/** Fetch a document and make sure it belongs to the project in the URL. */
export async function getProjectDocument(collectionId, id, projectId, label = 'Record') {
  let document;
  try {
    document = await adminDatabases.getDocument(DB_ID, collectionId, id);
  } catch (error) {
    if (error?.code === 404) throw new HttpError(404, `${label} not found.`, 'NOT_FOUND');
    throw error;
  }
  if (document.projectId !== projectId) throw new HttpError(404, `${label} not found.`, 'NOT_FOUND');
  return document;
}

/** Participant log routes: open on Clean Cooking projects and on projects with only the participant log (e.g. Power for Food). */
export const PARTICIPANT_MODULES = [CLEAN_COOKING_MODULE_KEY, PARTICIPANT_LOG_MODULE_KEY];
export const participantHandler = (need, handler, options = {}) => ccHandler(need, handler, { ...options, modules: PARTICIPANT_MODULES });
