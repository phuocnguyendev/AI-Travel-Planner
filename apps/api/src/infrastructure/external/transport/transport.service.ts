import { Injectable } from '@nestjs/common';

export type TransportMode = 'walking' | 'transit' | 'taxi' | 'car' | 'bus' | 'train' | 'flight';

export interface TransportOption {
  mode: TransportMode;
  distanceKm: number;
  travelMin: number;
  estimatedCost: number; // VND
  currency: string;
  convenience: 'low' | 'medium' | 'high';
  bookingUrl?: string;
  // Freshness/availability (F6): estimates, NOT live prices/availability.
  status: 'estimated';
  source: string;
}

// Deterministic per-mode profiles (Vietnam, rough estimates in VND).
const PROFILES: Record<TransportMode, { speed: number; base: number; perKm: number; overheadMin: number; minKm?: number; maxKm?: number; convenience: 'low' | 'medium' | 'high' }> = {
  walking: { speed: 4.5, base: 0, perKm: 0, overheadMin: 0, maxKm: 5, convenience: 'low' },
  transit: { speed: 20, base: 7000, perKm: 1500, overheadMin: 10, maxKm: 60, convenience: 'medium' },
  taxi: { speed: 30, base: 12000, perKm: 15000, overheadMin: 5, maxKm: 60, convenience: 'high' },
  car: { speed: 40, base: 0, perKm: 8000, overheadMin: 5, convenience: 'high' },
  bus: { speed: 45, base: 50000, perKm: 200, overheadMin: 30, minKm: 30, convenience: 'medium' },
  train: { speed: 60, base: 0, perKm: 400, overheadMin: 30, minKm: 50, convenience: 'high' },
  flight: { speed: 600, base: 400000, perKm: 800, overheadMin: 120, minKm: 250, convenience: 'medium' },
};

/**
 * Estimates transport options between two points (F5). Never invents live
 * prices/availability — everything is labelled `estimated` and offered with a
 * booking deep-link the user can verify (F6).
 */
@Injectable()
export class TransportService {
  private haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
    const R = 6371;
    const toRad = (d: number) => (d * Math.PI) / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  options(from: { lat: number; lng: number; name?: string }, to: { lat: number; lng: number; name?: string }): TransportOption[] {
    const km = this.haversineKm(from, to);
    const results: TransportOption[] = [];

    for (const mode of Object.keys(PROFILES) as TransportMode[]) {
      const p = PROFILES[mode];
      if (p.minKm && km < p.minKm) continue;
      if (p.maxKm && km > p.maxKm) continue;
      const travelMin = Math.round((km / p.speed) * 60 + p.overheadMin);
      const estimatedCost = Math.round(p.base + p.perKm * km);
      results.push({
        mode,
        distanceKm: Math.round(km * 10) / 10,
        travelMin,
        estimatedCost,
        currency: 'VND',
        convenience: p.convenience,
        bookingUrl: this.bookingUrl(mode, from.name, to.name),
        status: 'estimated',
        source: 'internal-estimate',
      });
    }
    return results.sort((a, b) => a.travelMin - b.travelMin);
  }

  private bookingUrl(mode: TransportMode, from?: string, to?: string): string | undefined {
    const q = encodeURIComponent(`${from || ''} ${to || ''}`.trim());
    if (mode === 'flight') return `https://www.google.com/travel/flights?q=${q}`;
    if (mode === 'train' || mode === 'bus') return `https://12go.asia/en/travel?q=${q}`;
    return undefined;
  }
}
