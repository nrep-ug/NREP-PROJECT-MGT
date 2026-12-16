'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { authenticatedFetch } from '@/lib/apiClient';

export const notificationKeys = { mine: ['notifications'], financeQueues: ['finance-queue-counts'] };

async function request(url, options = {}) {
  const response = await authenticatedFetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
  return data;
}

/** The signed-in person's notifications: { ready, unread, items }. Checked every minute. */
export function useNotifications({ enabled = true } = {}) {
  return useQuery({
    queryKey: notificationKeys.mine,
    queryFn: () => request('/api/notifications'),
    enabled,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
  });
}

/** Mark notifications read: { ids: [...] } or { all: true }. */
export function useMarkNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => request('/api/notifications', { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationKeys.mine }),
  });
}

/**
 * How many records wait on the signed-in person: { review, budgets }.
 * review: payments, budget changes and adjustments (Finance Reviewers);
 * budgets: budget proposals (Budget Approvers).
 */
export function useFinanceQueueCounts({ canReview, canApprove }) {
  return useQuery({
    queryKey: [...notificationKeys.financeQueues, Boolean(canReview), Boolean(canApprove)],
    enabled: Boolean(canReview || canApprove),
    refetchInterval: 60_000,
    staleTime: 30_000,
    queryFn: async () => {
      const [review, budgets] = await Promise.all([
        canReview ? request('/api/finance/review-queue') : null,
        canApprove ? request('/api/finance/budget-lines/approval-queue') : null,
      ]);
      return { review: review?.needsReview?.length || 0, budgets: budgets?.awaitingApproval?.length || 0 };
    },
  });
}
