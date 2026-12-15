'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { authenticatedFetch } from '@/lib/apiClient';
import { logframeKeys } from '@/hooks/useLogframe';

export const financeBudgetKeys = { project: (projectId) => ['finance-budget', projectId] };

async function getJson(url, fallback) {
  const response = await authenticatedFetch(url);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || fallback);
  return data;
}

/**
 * A project's Finance budget lines (with spend and balance) and activities,
 * for the Detailed budget page: { lines, activities }.
 */
export function useFinanceBudget(projectId) {
  return useQuery({
    queryKey: financeBudgetKeys.project(projectId),
    enabled: Boolean(projectId),
    queryFn: async () => {
      const id = encodeURIComponent(projectId);
      const [lineData, summary, activityData] = await Promise.all([
        getJson(`/api/finance/budget-lines?projectId=${id}`, 'Activity budgets could not be loaded.'),
        getJson(`/api/finance/summary?projectId=${id}`, 'Budget performance could not be loaded.'),
        getJson(`/api/finance/activities?projectId=${id}`, 'Activities could not be loaded.'),
      ]);
      // Spend and balance come from the summary; status and history from the register.
      const performance = new Map((summary.activities || []).map((line) => [line.$id, line]));
      return {
        lines: (lineData.budgetLines || []).map((line) => ({ ...line, ...(performance.get(line.$id) || {}) })),
        activities: activityData.activities || [],
      };
    },
  });
}

/**
 * Save something from the Detailed budget (a payment draft, a budget line, a
 * reallocation), then refresh the budget and the logframe's actuals.
 */
export function useFinanceBudgetSave(projectId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ url, method = 'POST', body }) => {
      const response = await authenticatedFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'It could not be saved. Please try again.');
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: financeBudgetKeys.project(projectId) });
      queryClient.invalidateQueries({ queryKey: logframeKeys.project(projectId) });
    },
  });
}
