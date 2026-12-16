import { handleFinanceRequest, readJson } from '@/lib/financeRoute';
import { updateReallocation } from '@/lib/financeService';
import { withFinanceNotice } from '@/lib/notifications/service';

export async function PATCH(request, { params }) {
  return handleFinanceRequest(request, async (context) => {
    const { id } = await params;
    return { reallocation: await withFinanceNotice(context, 'reallocation', updateReallocation(context, id, await readJson(request))) };
  });
}
