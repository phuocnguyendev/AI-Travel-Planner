import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface Destination {
  id: string;
  name: string;
  slug: string;
  province: string;
  region: string;
  imageUrl?: string;
  rating: number;
  reviewCount: number;
  tags: string[];
}

export function useDestinations(params?: { search?: string; region?: string; page?: number }) {
  return useQuery({
    queryKey: ['destinations', params],
    queryFn: () => api.get('/destinations', { params }).then((r) => r.data),
  });
}

export function useDestination(slug: string) {
  return useQuery({
    queryKey: ['destinations', slug],
    queryFn: () => api.get(`/destinations/${slug}`).then((r) => r.data),
    enabled: !!slug,
  });
}
