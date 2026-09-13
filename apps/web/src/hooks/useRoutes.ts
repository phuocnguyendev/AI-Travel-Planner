import { useQuery, useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

export type TravelMode = 'walking' | 'car' | 'transit';

export interface OptimizedRoute {
  mode: TravelMode;
  stops: any[];
  legs: { from: number; to: number; distanceKm: number; travelMin: number }[];
  totalDistanceKm: number;
  totalTravelMin: number;
  totalStopMin: number;
  overPacked: boolean;
  activeHours: number;
}

export function useDestinationRoute(slug: string, mode: TravelMode | null) {
  return useQuery<OptimizedRoute>({
    queryKey: ['route', 'destination', slug, mode],
    queryFn: () => api.get(`/routes/destination/${slug}`, { params: { mode } }).then((r) => r.data),
    enabled: !!slug && !!mode,
    staleTime: 5 * 60 * 1000,
  });
}

export function useOptimizeRoute() {
  return useMutation({
    mutationFn: (data: { points: any[]; mode?: TravelMode; startIndex?: number }) =>
      api.post('/routes/optimize', data).then((r) => r.data),
  });
}
