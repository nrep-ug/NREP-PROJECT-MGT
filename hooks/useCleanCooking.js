'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { authenticatedFetch } from '@/lib/apiClient';

const base = (projectId) => `/api/clean-cooking/${encodeURIComponent(projectId)}`;

export const cleanCookingKeys = {
  all: (projectId) => ['clean-cooking', projectId],
  status: (projectId) => ['clean-cooking', projectId, 'status'],
  summary: (projectId) => ['clean-cooking', projectId, 'summary'],
  companies: (projectId) => ['clean-cooking', projectId, 'companies'],
  sales: (projectId) => ['clean-cooking', projectId, 'sales'],
  champions: (projectId) => ['clean-cooking', projectId, 'champions'],
  districts: (projectId) => ['clean-cooking', projectId, 'districts'],
  hubs: (projectId) => ['clean-cooking', projectId, 'hubs'],
  marketFigures: (projectId) => ['clean-cooking', projectId, 'market-figures'],
  participants: (projectId) => ['clean-cooking', projectId, 'participants'],
  dataOwners: (projectId) => ['clean-cooking', projectId, 'data-owners'],
  sectionAccess: (projectId) => ['clean-cooking', projectId, 'section-access'],
};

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
    error.code = data.code;
    throw error;
  }
  return data;
}

/** Module status + caller permissions. 403/404 resolve to "not available" instead of erroring. */
export function useCleanCookingStatus(projectId) {
  return useQuery({
    queryKey: cleanCookingKeys.status(projectId),
    enabled: Boolean(projectId),
    staleTime: 60_000,
    retry: false,
    queryFn: async () => {
      try {
        return await request(base(projectId));
      } catch (error) {
        if (error.status === 403 || error.status === 404) return { enabled: false, access: null, unavailable: true };
        throw error;
      }
    },
  });
}

function useList(key, url, select, enabled = true) {
  return useQuery({ queryKey: key, queryFn: () => request(url), select, staleTime: 30_000, enabled });
}

/** Dashboard figures, for one period ({ value: '2025-06..2025-08' }) or all time. */
export const useCleanCookingSummary = (projectId, period = null) => useQuery({
  queryKey: [...cleanCookingKeys.summary(projectId), period?.value || 'all'],
  queryFn: () => request(`${base(projectId)}/summary${period ? `?period=${encodeURIComponent(period.value)}` : ''}`),
  staleTime: 30_000,
  placeholderData: keepPreviousData,
});
export const useCleanCookingCompanies = (projectId) =>
  useList(cleanCookingKeys.companies(projectId), `${base(projectId)}/companies`, (d) => d.companies);
export const useCleanCookingSales = (projectId) =>
  useList(cleanCookingKeys.sales(projectId), `${base(projectId)}/sales`, (d) => d.sales);
export const useCleanCookingChampions = (projectId) =>
  useList(cleanCookingKeys.champions(projectId), `${base(projectId)}/champions`, (d) => d.champions);
export const useCleanCookingFieldReports = (projectId) =>
  useList([...cleanCookingKeys.all(projectId), 'field-reports'], `${base(projectId)}/field-reports`);
/** Hubs + headline indicators: { hubs, summary }. */
export const useCleanCookingHubs = (projectId) =>
  useList(cleanCookingKeys.hubs(projectId), `${base(projectId)}/hubs`);
/** Market & sales figures: { figures, summary, notes, notDeployed }. */
export const useCleanCookingMarketFigures = (projectId) =>
  useList(cleanCookingKeys.marketFigures(projectId), `${base(projectId)}/market-figures`);
/** Participant log: { events, summary: { nrep, thirdParty }, canEdit, notDeployed }. */
export const useCleanCookingParticipants = (projectId, { enabled = true } = {}) =>
  useList(cleanCookingKeys.participants(projectId), `${base(projectId)}/participants`, undefined, Boolean(projectId) && enabled);
/** Data owners: { owners: { humanitarian, development }, members, canManage }. */
export const useCleanCookingDataOwners = (projectId) =>
  useList(cleanCookingKeys.dataOwners(projectId), `${base(projectId)}/data-owners`);
export const useCleanCookingDistricts = (projectId) =>
  useList(cleanCookingKeys.districts(projectId), `${base(projectId)}/districts`, (d) => d.districts);

/**
 * Generic mutation for Clean Cooking resources. Invalidates every Clean
 * Cooking query for the project on success so totals stay consistent.
 * Call as mutate({ path: '/companies', method: 'POST', body }).
 */
export function useCleanCookingMutation(projectId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ path = '', method = 'POST', body }) => request(`${base(projectId)}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    onSuccess: (_data, variables) => {
      if (variables?.skipInvalidate) return;
      queryClient.invalidateQueries({ queryKey: cleanCookingKeys.all(projectId) });
    },
  });
}

/** Team members and the Clean Cooking sections each may open (leads and admins only). Save with useCleanCookingMutation: { path: '/section-access', method: 'PUT', body: { accountId, sections } }. */
export function useSectionAccess(projectId, enabled = true) {
  return useQuery({
    queryKey: cleanCookingKeys.sectionAccess(projectId),
    enabled: Boolean(projectId) && enabled,
    queryFn: () => request(`${base(projectId)}/section-access`),
  });
}
