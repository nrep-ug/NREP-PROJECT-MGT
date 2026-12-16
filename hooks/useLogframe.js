'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { authenticatedFetch } from '@/lib/apiClient';
import { projectKeys } from '@/hooks/useProjects';

const base = (projectId) => `/api/projects/${encodeURIComponent(projectId)}/logframe`;
export const logframeKeys = { project: (projectId) => ['logframe', projectId] };

async function request(url, options = {}) {
  const response = await authenticatedFetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  let data = {};
  try { data = await response.json(); } catch { /* empty body */ }
  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return data;
}

/** { items, indicators, summary: { tree, totals }, canImport, canEditStatus, notDeployed } */
export function useLogframe(projectId) {
  return useQuery({
    queryKey: logframeKeys.project(projectId),
    queryFn: () => request(base(projectId)),
    enabled: Boolean(projectId),
    staleTime: 30_000,
  });
}

/** Check ({ apply: false }) or save ({ apply: true }) a template file's rows. */
export function useLogframeImport(projectId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => request(`${base(projectId)}/import`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: (data) => { if (data.applied) queryClient.invalidateQueries({ queryKey: logframeKeys.project(projectId) }); },
  });
}

/** Create project activities: { items: [{ itemId, assignedTo, startDate, dueDate }] } */
export function useCreateActivities(projectId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => request(`${base(projectId)}/activities`, { method: 'POST', body: JSON.stringify(body) }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: logframeKeys.project(projectId) });
      queryClient.invalidateQueries({ queryKey: projectKeys.milestones(projectId) });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useLogframeStatus(projectId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, status }) => request(`${base(projectId)}/items/${encodeURIComponent(itemId)}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: logframeKeys.project(projectId) });
      queryClient.invalidateQueries({ queryKey: projectKeys.milestones(projectId) });
    },
  });
}

/** Save the status and/or comment of one budget line: { itemId, key, status, comment }. */
export function useLineNoteSave(projectId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, ...body }) => request(`${base(projectId)}/items/${encodeURIComponent(itemId)}/lines`, { method: 'PUT', body: JSON.stringify(body) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: logframeKeys.project(projectId) }),
  });
}
