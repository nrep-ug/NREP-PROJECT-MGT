/**
 * POST /api/projects/[id]/report-folder  { code }
 * The Documents folder a report for this logframe code belongs in, created
 * when missing: Reports › Outcome 2 › Output 2.1 › Activity 2.1.3.
 * Returns { folderId, path }. The upload form then files the report there,
 * so no report is left loose at the top of Documents.
 */
import { adminDatabases, COLLECTIONS, DB_ID, ID, Query } from '@/lib/appwriteAdmin';
import { HttpError } from '@/lib/serverAuth';
import { loadLogframe, logframeHandler } from '@/lib/logframe/service';
import { ReportFolderError, reportFolderPath } from '@/lib/logframe/reportFolders';

async function findOrCreateFolder({ projectId, name, parentFolderId, accountId }) {
  const found = await adminDatabases.listDocuments(DB_ID, COLLECTIONS.DOCUMENT_FOLDERS, [
    Query.equal('projectId', projectId),
    Query.equal('name', name),
    parentFolderId ? Query.equal('parentFolderId', parentFolderId) : Query.isNull('parentFolderId'),
    Query.limit(1),
  ]);
  if (found.documents[0]) return found.documents[0];
  return adminDatabases.createDocument(DB_ID, COLLECTIONS.DOCUMENT_FOLDERS, ID.unique(), {
    projectId,
    name,
    parentFolderId: parentFolderId || null,
    projectFolder: !parentFolderId,
    createdBy: accountId,
    modifiedBy: accountId,
    isClientVisible: false,
    isStaffVisible: true,
    staffList: [],
    clientList: [],
  });
}

export const POST = logframeHandler('write', async ({ request, context, params }) => {
  const body = await request.json().catch(() => ({}));
  const { items, notDeployed } = await loadLogframe(params.id);
  if (notDeployed || !items.length) throw new HttpError(409, 'This project has no logframe yet, so reports cannot be filed by code. Import the logframe first.', 'NO_LOGFRAME');
  let path;
  try {
    path = reportFolderPath(items, body.code);
  } catch (error) {
    if (error instanceof ReportFolderError) throw new HttpError(400, error.message, 'VALIDATION_ERROR');
    throw error;
  }
  let parentFolderId = null;
  for (const name of path) {
    const folder = await findOrCreateFolder({ projectId: params.id, name, parentFolderId, accountId: context.accountId });
    parentFolderId = folder.$id;
  }
  return { folderId: parentFolderId, path };
});
