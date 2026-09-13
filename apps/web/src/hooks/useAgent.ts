import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface AgentResult {
  answer: string;
  trace: { step: number; tool: string; args: any; ok: boolean }[];
}

export function useAgent() {
  return useMutation<AgentResult, unknown, string>({
    mutationFn: (goal: string) => api.post('/ai/agent', { goal }).then((r) => r.data),
  });
}

export function useHotelRecommendations(slug: string, enabled = true) {
  return useQuery({
    queryKey: ['hotels', slug],
    queryFn: () => api.get(`/recommendations/hotels/${slug}`).then((r) => r.data),
    enabled: !!slug && enabled,
    staleTime: 5 * 60 * 1000,
  });
}
