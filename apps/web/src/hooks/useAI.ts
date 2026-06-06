import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface GenerateOptions {
  destination: string;
  startDate: string;
  endDate: string;
  budget?: number;
  interests?: string[];
  travelStyle?: string;
  groupSize?: number;
  specialRequests?: string;
  tripId?: string;
}

export function useGenerateItinerary() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: GenerateOptions) =>
      api.post('/ai/generate-itinerary', data).then((r) => r.data),
    onSuccess: (_, vars) => {
      if (vars.tripId) qc.invalidateQueries({ queryKey: ['trips', vars.tripId] });
    },
  });
}

export function useAIChat() {
  return useMutation({
    mutationFn: (data: { messages: { role: 'user' | 'assistant'; content: string }[]; destination?: string }) =>
      api.post('/ai/chat', data).then((r) => r.data),
  });
}
