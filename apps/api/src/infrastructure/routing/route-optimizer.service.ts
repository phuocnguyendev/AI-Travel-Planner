import { Injectable } from '@nestjs/common';

export type TravelMode = 'walking' | 'car' | 'transit';

export interface RoutePoint {
  id?: string;
  name?: string;
  lat: number;
  lng: number;
  durationMin?: number; // time spent at this stop (activity duration)
}

export interface RouteLeg {
  from: number;
  to: number;
  distanceKm: number;
  travelMin: number;
}

// Average speed (km/h) and a fixed per-leg overhead (min) per mode.
const MODE: Record<TravelMode, { speed: number; overhead: number }> = {
  walking: { speed: 4.5, overhead: 0 },
  car: { speed: 30, overhead: 3 },
  transit: { speed: 18, overhead: 6 },
};

// A day is "over-packed" past this many active hours (travel + stops).
const OVERPACKED_HOURS = 10;

@Injectable()
export class RouteOptimizerService {
  private haversineKm(a: RoutePoint, b: RoutePoint): number {
    const R = 6371;
    const toRad = (d: number) => (d * Math.PI) / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const lat1 = toRad(a.lat);
    const lat2 = toRad(b.lat);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  private buildMatrix(points: RoutePoint[]): number[][] {
    const n = points.length;
    const m = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const d = this.haversineKm(points[i], points[j]);
        m[i][j] = d;
        m[j][i] = d;
      }
    return m;
  }

  private nearestNeighbor(matrix: number[][], start: number): number[] {
    const n = matrix.length;
    const visited = new Array(n).fill(false);
    const order = [start];
    visited[start] = true;
    for (let k = 1; k < n; k++) {
      const last = order[order.length - 1];
      let best = -1;
      let bestD = Infinity;
      for (let j = 0; j < n; j++) {
        if (!visited[j] && matrix[last][j] < bestD) {
          bestD = matrix[last][j];
          best = j;
        }
      }
      order.push(best);
      visited[best] = true;
    }
    return order;
  }

  private routeLength(order: number[], matrix: number[][]): number {
    let total = 0;
    for (let i = 0; i < order.length - 1; i++) total += matrix[order[i]][order[i + 1]];
    return total;
  }

  // 2-opt local search: reverse segments while it shortens the total distance.
  private twoOpt(order: number[], matrix: number[][]): number[] {
    let best = order.slice();
    let improved = true;
    while (improved) {
      improved = false;
      for (let i = 1; i < best.length - 1; i++) {
        for (let j = i + 1; j < best.length; j++) {
          const candidate = best.slice(0, i).concat(best.slice(i, j + 1).reverse(), best.slice(j + 1));
          if (this.routeLength(candidate, matrix) + 1e-9 < this.routeLength(best, matrix)) {
            best = candidate;
            improved = true;
          }
        }
      }
    }
    return best;
  }

  optimize(points: RoutePoint[], mode: TravelMode = 'car', startIndex = 0) {
    if (points.length <= 1) {
      return {
        mode,
        order: points.map((_, i) => i),
        points,
        legs: [] as RouteLeg[],
        totalDistanceKm: 0,
        totalTravelMin: 0,
        totalStopMin: points[0]?.durationMin || 0,
        overPacked: false,
      };
    }

    const matrix = this.buildMatrix(points);
    const nn = this.nearestNeighbor(matrix, Math.min(startIndex, points.length - 1));
    const order = this.twoOpt(nn, matrix);

    const { speed, overhead } = MODE[mode];
    const legs: RouteLeg[] = [];
    let totalDistanceKm = 0;
    let totalTravelMin = 0;
    for (let i = 0; i < order.length - 1; i++) {
      const d = matrix[order[i]][order[i + 1]];
      const travelMin = (d / speed) * 60 + overhead;
      legs.push({ from: order[i], to: order[i + 1], distanceKm: round(d), travelMin: round(travelMin) });
      totalDistanceKm += d;
      totalTravelMin += travelMin;
    }

    const orderedPoints = order.map((i) => points[i]);
    const totalStopMin = orderedPoints.reduce((s, p) => s + (p.durationMin || 0), 0);
    const activeHours = (totalTravelMin + totalStopMin) / 60;

    return {
      mode,
      order,
      points: orderedPoints,
      legs,
      totalDistanceKm: round(totalDistanceKm),
      totalTravelMin: Math.round(totalTravelMin),
      totalStopMin,
      overPacked: activeHours > OVERPACKED_HOURS,
      activeHours: round(activeHours),
    };
  }
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
