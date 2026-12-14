/**
 * POST: check (apply: false) or save (apply: true) a logframe template file.
 * Body: { rows: [{ Code, Level, … }], apply, removeMissing, source }.
 * Project owners/managers and admins only.
 */
import { importLogframe, logframeHandler, readBody } from '@/lib/logframe/service';

export const POST = logframeHandler('manage', async ({ request, params, context }) => {
  const body = await readBody(request);
  return importLogframe({
    projectId: params.id,
    rows: body.rows,
    apply: body.apply === true,
    removeMissing: body.removeMissing === true,
    source: body.source,
    accountId: context.accountId,
  });
});
