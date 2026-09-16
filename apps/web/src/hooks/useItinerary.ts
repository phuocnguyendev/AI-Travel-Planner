import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function useRegenerateDay() {
  return useMutation({
    mutationFn: (data: {
      destination: string;
      totalDays: number;
      day: number;
      budget?: number;
      interests?: string[];
      travelStyle?: string;
      groupSize?: number;
      currentDays?: any[];
    }) => api.post('/ai/itinerary/regenerate-day', data).then((r) => r.data),
  });
}

export function useAdjustItinerary() {
  return useMutation({
    mutationFn: (data: { days: any[]; command?: string; instruction?: string }) =>
      api.post('/ai/itinerary/adjust', data).then((r) => r.data),
  });
}

export function usePlanBudget() {
  return useMutation({
    mutationFn: (data: { total: number; days: number; groupSize?: number; travelStyle?: string }) =>
      api.post('/ai/budget/plan', data).then((r) => r.data),
  });
}

export function useCheckBudget() {
  return useMutation({
    mutationFn: (data: { budget: number; days: any[]; groupSize?: number }) =>
      api.post('/ai/budget/check', data).then((r) => r.data),
  });
}

export function useTripAssistant() {
  return useMutation({
    mutationFn: (data: { days: any[]; message: string; context?: string }) =>
      api.post('/ai/assistant', data).then((r) => r.data),
  });
}

export function useWeatherAdjust() {
  return useMutation({
    mutationFn: (data: { days: any[]; lat: number; lng: number; date?: string; place?: string }) =>
      api.post('/ai/itinerary/weather-adjust', data).then((r) => r.data),
  });
}

export function useSaveItinerary(tripId: string) {
  return useMutation({
    mutationFn: (data: { itineraries: any[]; label?: string }) =>
      api.post(`/trips/${tripId}/itinerary`, data).then((r) => r.data),
  });
}

export function useVersions(tripId: string, enabled = false) {
  return useQuery({
    queryKey: ['trips', tripId, 'versions'],
    queryFn: () => api.get(`/trips/${tripId}/itinerary/versions`).then((r) => r.data),
    enabled: !!tripId && enabled,
  });
}

export function useRestoreVersion(tripId: string) {
  return useMutation({
    mutationFn: (versionId: string) =>
      api.post(`/trips/${tripId}/itinerary/versions/${versionId}/restore`).then((r) => r.data),
  });
}

export function useShareTrip(tripId: string) {
  return useMutation({
    mutationFn: () => api.post(`/trips/${tripId}/share`).then((r) => r.data),
  });
}

export function useCreateProposal(tripId: string) {
  return useMutation({
    mutationFn: (data: { after: any[]; reason?: string; createdBy?: string }) =>
      api.post(`/trips/${tripId}/proposals`, data).then((r) => r.data),
  });
}

export function useProposals(tripId: string, enabled = true) {
  return useQuery({
    queryKey: ['trips', tripId, 'proposals'],
    queryFn: () => api.get(`/trips/${tripId}/proposals`).then((r) => r.data),
    enabled: !!tripId && enabled,
  });
}

export function useDecideProposal(tripId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ pid, decision }: { pid: string; decision: 'approve' | 'reject' }) =>
      api.post(`/trips/${tripId}/proposals/${pid}/${decision}`).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['trips', tripId, 'proposals'] });
      qc.invalidateQueries({ queryKey: ['trips', tripId] });
    },
  });
}

export function useExtractConstraints() {
  return useMutation({
    mutationFn: (text: string) => api.post('/ai/constraints/extract', { text }).then((r) => r.data),
  });
}

export interface ValidationResult {
  valid: boolean;
  violations: { type: string; severity: 'error' | 'warning' | 'info'; day?: number; message: string }[];
  checked: string[];
}

export function useValidateItinerary() {
  return useMutation<ValidationResult, unknown, { days: any[]; constraints?: any; travelers?: number }>({
    mutationFn: (data) => api.post('/ai/itinerary/validate', data).then((r) => r.data),
  });
}

export function useEnrichCoords(tripId: string, days: any[]) {
  return useQuery<any[]>({
    queryKey: ['enrich-coords', tripId, (days || []).length],
    queryFn: () => api.post('/ai/itinerary/enrich-coords', { days }).then((r) => r.data.days),
    enabled: (days || []).length > 0,
    staleTime: 5 * 60 * 1000,
  });
}

export function useScoreItinerary() {
  return useMutation({
    mutationFn: (data: { days: any[]; constraints?: any; travelers?: number }) =>
      api.post('/ai/itinerary/score', data).then((r) => r.data),
  });
}

export function usePlanTrip() {
  return useMutation({
    mutationFn: (data: {
      destination: string; startDate: string; endDate: string;
      budget?: number; groupSize?: number; interests?: string[];
      travelStyle?: string; freeText?: string; tripId?: string;
    }) => api.post('/ai/itinerary/plan', data).then((r) => r.data),
  });
}
