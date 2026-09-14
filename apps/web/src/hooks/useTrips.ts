import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface ItineraryItem {
  time: string;
  type: string;
  name: string;
  description: string;
  duration: number;
  estimatedCost: number;
  address?: string;
  tips?: string;
}

export interface ItineraryDay {
  day: number;
  date: string;
  title: string;
  theme: string;
  items: ItineraryItem[];
}

export interface Trip {
  id: string;
  title: string;
  description?: string;
  startDate: string;
  endDate: string;
  budget?: number;
  status: string;
  itineraries: any[];
  cities?: any[];
  createdAt: string;
}

export function useTrips() {
  return useQuery({
    queryKey: ['trips'],
    queryFn: () => api.get('/trips').then((r) => r.data as Trip[]),
  });
}

export function useTrip(id: string) {
  return useQuery({
    queryKey: ['trips', id],
    queryFn: () => api.get(`/trips/${id}`).then((r) => r.data as Trip),
    enabled: !!id,
  });
}

export function useCreateTrip() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<Trip>) => api.post('/trips', data).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['trips'] }),
  });
}

export function useUpdateTrip() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: Partial<Trip> & { id: string }) =>
      api.patch(`/trips/${id}`, data).then((r) => r.data),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['trips'] });
      qc.invalidateQueries({ queryKey: ['trips', vars.id] });
    },
  });
}

export function useDeleteTrip() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/trips/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['trips'] }),
  });
}
