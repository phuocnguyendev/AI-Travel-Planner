import { Injectable } from '@nestjs/common';
import { ConstraintModel } from '../../domain/planning/constraint.model';
import { ItineraryDay } from '../../domain/planning/itinerary.schema';
import { ValidationResult, Violation } from '../../domain/planning/validation.types';

// Mode speeds (km/h) for travel-time feasibility checks.
const MODE_SPEED: Record<string, number> = { walking: 4.5, car: 30, transit: 18 };

/**
 * Deterministic itinerary validator (F2). No LLM. Enforces hard constraints as
 * `error` and flags soft mismatches as `warning`. Geo/time checks only run when
 * items carry coordinates/times; otherwise they are skipped (not failed).
 */
@Injectable()
export class ItineraryValidationService {
  validate(
    days: ItineraryDay[],
    constraints: ConstraintModel = {} as ConstraintModel,
    opts: { travelers?: number } = {},
  ): ValidationResult {
    const violations: Violation[] = [];
    const checked = new Set<string>();
    const travelers = constraints.travelers || opts.travelers || 1;
    const speed = MODE_SPEED[constraints.transportPreference?.[0] || 'walking'] || 4.5;

    // --- Date range ---
    if (constraints.dates?.start && constraints.dates?.end) {
      checked.add('INVALID_DATE');
      if (new Date(constraints.dates.end) < new Date(constraints.dates.start)) {
        violations.push({ type: 'INVALID_DATE', severity: 'error', message: 'Ngày kết thúc trước ngày bắt đầu.' });
      }
    }

    let grandTotal = 0;
    const seenNames = new Map<string, number>();

    for (const day of days) {
      const items = day.items || [];
      const d = day.day;

      // --- Activity density ---
      if (constraints.minActivitiesPerDay || constraints.maxActivitiesPerDay) {
        checked.add('ACTIVITY_DENSITY');
        if (constraints.maxActivitiesPerDay && items.length > constraints.maxActivitiesPerDay) {
          violations.push({ type: 'ACTIVITY_DENSITY', severity: 'error', day: d, message: `Ngày ${d} có ${items.length} hoạt động, vượt tối đa ${constraints.maxActivitiesPerDay}.` });
        }
        if (constraints.minActivitiesPerDay && items.length < constraints.minActivitiesPerDay) {
          violations.push({ type: 'ACTIVITY_DENSITY', severity: 'error', day: d, message: `Ngày ${d} chỉ có ${items.length} hoạt động, dưới tối thiểu ${constraints.minActivitiesPerDay}.` });
        }
      }

      // --- Daily spend ---
      const dayCost = items.reduce((s, it) => s + (Number(it.estimatedCost) || 0), 0) * travelers;
      grandTotal += dayCost;
      if (constraints.maxDailySpend) {
        checked.add('DAILY_SPEND');
        if (dayCost > constraints.maxDailySpend) {
          violations.push({ type: 'DAILY_SPEND', severity: 'error', day: d, message: `Ngày ${d} chi ~${dayCost.toLocaleString('vi-VN')} vượt giới hạn ngày ${constraints.maxDailySpend.toLocaleString('vi-VN')}.` });
        }
      }

      // --- Schedule earliest start ---
      if (constraints.schedule?.earliestStartTime && items[0]?.time) {
        checked.add('SCHEDULE');
        const earliest = toMinutes(constraints.schedule.earliestStartTime);
        const first = toMinutes(items[0].time);
        if (earliest != null && first != null && first < earliest) {
          violations.push({ type: 'SCHEDULE', severity: 'error', day: d, message: `Ngày ${d} bắt đầu lúc ${items[0].time}, sớm hơn mốc ${constraints.schedule.earliestStartTime}.` });
        }
      }

      // --- Geo checks (only when coords exist) ---
      let dayWalkKm = 0;
      for (let i = 0; i < items.length - 1; i++) {
        const a = items[i];
        const b = items[i + 1];
        if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) continue;
        const km = haversineKm(a.lat, a.lng, b.lat, b.lng);
        dayWalkKm += km;

        // travel time vs available gap
        const ta = toMinutes(a.time);
        const tb = toMinutes(b.time);
        if (ta != null && tb != null) {
          checked.add('TRAVEL_TIME');
          const travelMin = (km / speed) * 60;
          const gap = tb - ta - (a.duration || 0);
          if (travelMin > gap + 1) {
            violations.push({ type: 'TRAVEL_TIME', severity: 'error', day: d, message: `Ngày ${d}: từ "${a.name}" đến "${b.name}" cần ~${Math.round(travelMin)} phút nhưng lịch chỉ chừa ${Math.round(gap)} phút.` });
          }
        }
      }
      if (constraints.walking?.maxKmPerDay && dayWalkKm > 0) {
        checked.add('WALKING_DISTANCE');
        if (dayWalkKm > constraints.walking.maxKmPerDay + 0.01) {
          violations.push({ type: 'WALKING_DISTANCE', severity: 'error', day: d, message: `Ngày ${d} đi bộ ~${dayWalkKm.toFixed(1)}km, vượt tối đa ${constraints.walking.maxKmPerDay}km.` });
        }
      }

      // --- Avoid + duplicates ---
      for (const it of items) {
        const key = normalize(it.name);
        seenNames.set(key, (seenNames.get(key) || 0) + 1);
        if (constraints.avoid?.length) {
          checked.add('AVOID');
          if (constraints.avoid.some((a) => key.includes(normalize(a)))) {
            violations.push({ type: 'AVOID', severity: 'error', day: d, message: `Ngày ${d} chứa địa điểm cần tránh: "${it.name}".` });
          }
        }
      }
    }

    // --- Global budget ---
    if (constraints.budget?.max) {
      checked.add('BUDGET');
      if (grandTotal > constraints.budget.max) {
        violations.push({ type: 'BUDGET', severity: 'error', message: `Tổng ~${grandTotal.toLocaleString('vi-VN')} vượt ngân sách ${constraints.budget.max.toLocaleString('vi-VN')} ${constraints.budget.currency}.` });
      }
    }

    // --- Duplicates ---
    for (const [name, count] of seenNames) {
      if (count > 1 && name) {
        checked.add('DUPLICATE');
        violations.push({ type: 'DUPLICATE', severity: 'warning', message: `Địa điểm lặp lại ${count} lần: "${name}".` });
      }
    }

    // --- Must-visit ---
    if (constraints.mustVisit?.length) {
      checked.add('MUST_VISIT');
      for (const must of constraints.mustVisit) {
        const found = [...seenNames.keys()].some((n) => n.includes(normalize(must)));
        if (!found) {
          violations.push({ type: 'MUST_VISIT', severity: 'warning', message: `Chưa có địa điểm bắt buộc: "${must}".` });
        }
      }
    }

    return {
      valid: !violations.some((v) => v.severity === 'error'),
      violations,
      checked: [...checked],
    };
  }
}

function toMinutes(t?: string): number | null {
  if (!t) return null;
  const m = t.match(/(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function normalize(s: string): string {
  return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').trim();
}
