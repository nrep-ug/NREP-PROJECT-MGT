/**
 * GET: { budgets: { projectId: amount } } for the projects whose money the
 * caller may see (lib/budgetAccess); everyone else gets an empty list.
 */
import { NextResponse } from 'next/server';
import { visibleBudgets } from '@/lib/projectBudgets';
import { authenticateRequest, isStaffContext } from '@/lib/routeAuth';

export async function GET(request) {
  const { context, response } = await authenticateRequest(request);
  if (response) return response;
  if (!isStaffContext(context)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  try {
    return NextResponse.json({ budgets: await visibleBudgets(context) });
  } catch (error) {
    console.error('[API /project-budgets GET]', error);
    return NextResponse.json({ error: 'Budgets could not be loaded.' }, { status: 500 });
  }
}
