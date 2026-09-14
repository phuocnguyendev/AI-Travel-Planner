import { Injectable } from '@nestjs/common';
import { ConstraintModel } from '../../domain/planning/constraint.model';
import { ItineraryDay } from '../../domain/planning/itinerary.schema';
import { ValidationResult } from '../../domain/planning/validation.types';

export interface ScoreResult {
  overall: number;
  dimensions: Record<string, number>;
  explanation: string[];
}

const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Math.round(n)));

/**
 * Deterministic itinerary scoring (F10) + user-safe explanations (F9). No LLM —
 * scores are computed from structured data so they're transparent and stable.
 */
@Injectable()
export class ScoringService {
  score(days: ItineraryDay[], constraints: ConstraintModel = {} as ConstraintModel, validation?: ValidationResult): ScoreResult {
    const travelers = constraints.travelers || 1;
    const explanation: string[] = [];
    const dims: Record<string, number> = {};

    // Constraint satisfaction — driven by validation violations.
    if (validation) {
      const errors = validation.violations.filter((v) => v.severity === 'error').length;
      const warnings = validation.violations.filter((v) => v.severity === 'warning').length;
      dims.constraintSatisfaction = clamp(100 - errors * 20 - warnings * 5);
      explanation.push(validation.valid ? 'Thoả tất cả ràng buộc cứng.' : `Còn ${errors} lỗi ràng buộc cần sửa.`);
    } else {
      dims.constraintSatisfaction = 80;
    }

    // Budget — closeness to (but within) budget.
    const total = days.reduce((s, d) => s + (d.items || []).reduce((a, it) => a + (Number(it.estimatedCost) || 0), 0), 0) * travelers;
    if (constraints.budget?.max) {
      const ratio = total / constraints.budget.max;
      dims.budget = ratio <= 1 ? clamp(100 - Math.abs(0.9 - ratio) * 60) : clamp(100 - (ratio - 1) * 120);
      explanation.push(
        ratio <= 1
          ? `Trong ngân sách (dùng ~${Math.round(ratio * 100)}%).`
          : `Vượt ngân sách ~${Math.round((ratio - 1) * 100)}%.`,
      );
    } else {
      dims.budget = 80;
    }

    // Route efficiency — average walking distance per day among geo-located stops.
    let totalKm = 0;
    let geoDays = 0;
    for (const d of days) {
      const items = (d.items || []).filter((it) => it.lat != null && it.lng != null);
      if (items.length < 2) continue;
      geoDays++;
      for (let i = 0; i < items.length - 1; i++) {
        totalKm += haversineKm(items[i].lat!, items[i].lng!, items[i + 1].lat!, items[i + 1].lng!);
      }
    }
    if (geoDays > 0) {
      const avgKm = totalKm / geoDays;
      dims.routeEfficiency = clamp(100 - avgKm * 3, 20);
      explanation.push(`Địa điểm khá gọn (~${avgKm.toFixed(1)} km/ngày).`);
    } else {
      dims.routeEfficiency = 80;
    }

    // Preference match — interests present in item names/descriptions.
    if (constraints.interests?.length) {
      const text = normalize(JSON.stringify(days));
      const matched = constraints.interests.filter((i) => text.includes(normalize(i))).length;
      const pct = Math.round((matched / constraints.interests.length) * 100);
      dims.preferenceMatch = clamp(pct);
      explanation.push(`${pct}% khớp sở thích.`);
    } else {
      dims.preferenceMatch = 80;
    }

    // Activity density — ideal 4..6 per day.
    const deviations = days.map((d) => {
      const n = (d.items || []).length;
      if (n < 4) return 4 - n;
      if (n > 6) return n - 6;
      return 0;
    });
    const avgDev = deviations.reduce((a, b) => a + b, 0) / Math.max(1, days.length);
    dims.activityDensity = clamp(100 - avgDev * 15);
    if (avgDev === 0) explanation.push('Mật độ hoạt động hợp lý.');

    // Weather — neutral unless provided elsewhere (P1/R5 will feed real data).
    dims.weatherCompatibility = 85;

    const overall = clamp(
      dims.constraintSatisfaction * 0.3 +
        dims.budget * 0.2 +
        dims.preferenceMatch * 0.2 +
        dims.routeEfficiency * 0.15 +
        dims.activityDensity * 0.1 +
        dims.weatherCompatibility * 0.05,
    );

    return { overall, dimensions: dims, explanation };
  }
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
  return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
}
