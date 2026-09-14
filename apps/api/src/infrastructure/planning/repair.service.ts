import { Injectable } from '@nestjs/common';
import { ConstraintModel } from '../../domain/planning/constraint.model';
import { ItineraryDay } from '../../domain/planning/itinerary.schema';

const MODE_SPEED: Record<string, number> = { walking: 4.5, car: 30, transit: 18 };

/**
 * Deterministic, cheap itinerary repairs applied BEFORE asking the LLM.
 * Currently: reschedule item times so travel time between consecutive
 * geo-located stops always fits. Pure & unit-testable.
 */
@Injectable()
export class RepairService {
  /** Push later item times on each day so every leg has enough travel time. */
  rescheduleForTravelTime(days: ItineraryDay[], constraints: ConstraintModel = {} as ConstraintModel): ItineraryDay[] {
    const speed = MODE_SPEED[constraints.transportPreference?.[0] || 'walking'] || 4.5;

    return days.map((day) => {
      const items = (day.items || []).map((it) => ({ ...it }));
      for (let i = 0; i < items.length - 1; i++) {
        const a = items[i];
        const b = items[i + 1];
        const ta = toMinutes(a.time);
        const tb = toMinutes(b.time);
        if (ta == null || tb == null) continue;
        if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) continue;

        const km = haversineKm(a.lat, a.lng, b.lat, b.lng);
        const travelMin = Math.ceil((km / speed) * 60);
        const needed = ta + (a.duration || 0) + travelMin;
        if (tb < needed) {
          const delta = needed - tb;
          // Shift this and every subsequent item on the day by delta.
          for (let j = i + 1; j < items.length; j++) {
            const t = toMinutes(items[j].time);
            if (t != null) items[j].time = fromMinutes(t + delta);
          }
        }
      }
      return { ...day, items };
    });
  }
}

function toMinutes(t?: string): number | null {
  if (!t) return null;
  const m = t.match(/(\d{1,2}):(\d{2})/);
  return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : null;
}

function fromMinutes(total: number): string {
  const capped = Math.min(total, 23 * 60 + 59);
  const h = Math.floor(capped / 60);
  const m = capped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
