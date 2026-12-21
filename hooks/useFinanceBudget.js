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

async function sendJson(url, body) {
  const response = await authenticatedFetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'It could not be saved. Please try again.');
  return data;
}

/**
 * "Spent" on one budget line: save the payment, attach the receipt (if any)
 * and send it for approval in one go. Actual changes once it is approved.
 * { expense, file, missingReason, assignedReviewerId } → the submitted payment.
 * If a later step fails the payment stays as a draft on the Expenses page.
 */
export function useRecordSpent(projectId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ expense, file, missingReason, assignedReviewerId, override = null }) => {
      const { expenditure } = await sendJson('/api/finance/expenditures', expense);
      const id = encodeURIComponent(expenditure.$id);
      try {
        if (file) {
          const form = new FormData();
          form.append('file', file);
          const response = await authenticatedFetch(`/api/finance/expenditures/${id}/evidence`, { method: 'POST', body: form });
          const data = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(data.error || 'The receipt could not be uploaded.');
        }
        return (await sendJson(`/api/finance/expenditures/${id}/submit`, {
          evidenceMissingReason: file ? null : missingReason,
          assignedReviewerId: assignedReviewerId || null,
          override,
        })).expenditure;
      } catch (error) {
        const saved = new Error(`${error.message} The payment was saved as a draft; finish it on the Expenses page.`);
        saved.draftId = expenditure.$id;
        throw saved;
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: financeBudgetKeys.project(projectId) });
      queryClient.invalidateQueries({ queryKey: logframeKeys.project(projectId) });
    },
  });
}
