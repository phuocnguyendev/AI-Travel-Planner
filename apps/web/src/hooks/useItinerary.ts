import { useMutation } from '@tanstack/react-query';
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
