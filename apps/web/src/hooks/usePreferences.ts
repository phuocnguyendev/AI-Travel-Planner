import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function usePreferences() {
  return useQuery({
    queryKey: ['preferences'],
    queryFn: () => api.get('/users/me/preferences').then((r) => r.data),
  });
}

export function useUpdatePreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => api.put('/users/me/preferences', data).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['preferences'] }),
  });
}

export function useAddPreferenceEvent() {
  return useMutation({
    mutationFn: (data: { type: string; placeId?: string; destinationId?: string }) =>
      api.post('/preferences/events', data).then((r) => r.data),
  });
}
