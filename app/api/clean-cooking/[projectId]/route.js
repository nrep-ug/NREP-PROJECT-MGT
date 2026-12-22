/**
 * Clean Cooking module status for a project.
 * GET:  { enabled, participantLog, access } — used by the project page to show the tabs.
 * POST: enable Clean Cooking on this project, or with { module: 'participant_log' }
 *       only the participant log and People reached (organization admins only).
 */
import { adminDatabases, DB_ID, ID, Query } from '@/lib/appwriteAdmin';
import { CC, ccHandler, HttpError, isModuleEnabled } from '@/lib/cleanCooking/service';
import { CLEAN_COOKING_MODULE_KEY, PARTICIPANT_LOG_MODULE_KEY } from '@/lib/cleanCooking/schema.cjs';

export const GET = ccHandler('read', async ({ params, access }) => ({
  enabled: await isModuleEnabled(params.projectId),
  participantLog: await isModuleEnabled(params.projectId, [PARTICIPANT_LOG_MODULE_KEY]),
  access: { canContribute: access.canContribute, canWrite: access.canWrite, canManage: access.canManage, fullAccess: access.fullAccess, sections: access.sections, canPublish: access.canPublish },
}), { requireEnabled: false });

export const POST = ccHandler('manage', async ({ request, context, params }) => {
  if (!context.isAdmin) {
    throw new HttpError(403, 'Only administrators can enable Clean Cooking on a project.', 'ADMIN_REQUIRED');
  }
  const body = await request.json().catch(() => ({}));
  const moduleKey = body?.module === PARTICIPANT_LOG_MODULE_KEY ? PARTICIPANT_LOG_MODULE_KEY : CLEAN_COOKING_MODULE_KEY;
  let existing;
  try {
    existing = await adminDatabases.listDocuments(DB_ID, CC.PROJECT_MODULES, [
      Query.equal('projectId', params.projectId),
      Query.equal('moduleKey', moduleKey),
      Query.limit(1),
    ]);
  } catch (error) {
    if (error?.code === 404) {
      throw new HttpError(
        503,
        'The Clean Cooking database tables have not been created yet. Run "npm run schema:clean-cooking -- --apply" first.',
        'SCHEMA_MISSING'
      );
    }
    throw error;
  }
  if (existing.documents[0]) {
    await adminDatabases.updateDocument(DB_ID, CC.PROJECT_MODULES, existing.documents[0].$id, {
      enabled: true,
      enabledBy: context.accountId,
    });
  } else {
    await adminDatabases.createDocument(DB_ID, CC.PROJECT_MODULES, ID.unique(), {
      projectId: params.projectId,
      moduleKey,
      enabled: true,
      enabledBy: context.accountId,
    });
  }
  return moduleKey === PARTICIPANT_LOG_MODULE_KEY ? { participantLog: true } : { enabled: true };
}, { requireEnabled: false });
