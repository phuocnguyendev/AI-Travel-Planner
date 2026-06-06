import { useQuery, useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function useTrending(limit = 8) {
  return useQuery({
    queryKey: ['recommendations', 'trending', limit],
    queryFn: () => api.get('/recommendations/trending', { params: { limit } }).then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });
}

export function useSemanticSearch(query: string, region?: string) {
  return useQuery({
    queryKey: ['recommendations', 'search', query, region],
    queryFn: () => api.get('/recommendations/search', { params: { query, region } }).then((r) => r.data),
    enabled: query.length > 2,
    staleTime: 2 * 60 * 1000,
  });
}

export function useSimilarDestinations(destinationId: string) {
  return useQuery({
    queryKey: ['recommendations', 'similar', destinationId],
    queryFn: () => api.get('/recommendations/similar', { params: { destinationId } }).then((r) => r.data),
    enabled: !!destinationId,
    staleTime: 10 * 60 * 1000,
  });
}

export function usePersonalized(enabled = false) {
  return useQuery({
    queryKey: ['recommendations', 'personalized'],
    queryFn: () => api.get('/recommendations/personalized').then((r) => r.data),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function useTripSuggest() {
  return useMutation({
    mutationFn: (data: { prompt: string; userId?: string }) =>
      api.post('/recommendations/suggest', data).then((r) => r.data),
  });
}
