import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface SearchFilters {
  query?: string;
  region?: string;
  tags?: string[];
  minRating?: number;
  page?: number;
  limit?: number;
}

export interface Facet {
  value: string;
  count: number;
}

export interface SearchResponse {
  engine: 'elasticsearch' | 'postgres';
  hits: any[];
  total: number;
  facets: { regions: Facet[]; tags: Facet[] };
  page: number;
  limit: number;
  totalPages: number;
  tookMs?: number;
}

export function useSearchDestinations(filters: SearchFilters, enabled = true) {
  return useQuery<SearchResponse>({
    queryKey: ['search', 'destinations', filters],
    queryFn: () =>
      api
        .get('/search/destinations', {
          params: {
            query: filters.query || undefined,
            region: filters.region || undefined,
            tags: filters.tags?.length ? filters.tags.join(',') : undefined,
            minRating: filters.minRating || undefined,
            page: filters.page || 1,
            limit: filters.limit || 12,
          },
        })
        .then((r) => r.data),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
  });
}

export function useAutocomplete(query: string) {
  return useQuery<any[]>({
    queryKey: ['search', 'autocomplete', query],
    queryFn: () => api.get('/search/autocomplete', { params: { query } }).then((r) => r.data),
    enabled: query.trim().length >= 1,
    staleTime: 30 * 1000,
  });
}
