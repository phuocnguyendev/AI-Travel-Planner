import { RouteOptimizerService, RoutePoint } from './route-optimizer.service';

describe('RouteOptimizerService', () => {
  const svc = new RouteOptimizerService();

  const points: RoutePoint[] = [
    { name: 'A', lat: 11.94, lng: 108.43 },
    { name: 'B', lat: 11.96, lng: 108.45 },
    { name: 'C', lat: 11.95, lng: 108.44 },
    { name: 'D', lat: 11.93, lng: 108.42 },
  ];

  it('returns every point exactly once (a valid permutation)', () => {
    const r = svc.optimize(points, 'car');
    expect(r.points).toHaveLength(points.length);
    const names = r.points.map((p) => p.name).sort();
    expect(names).toEqual(['A', 'B', 'C', 'D']);
    expect(r.legs).toHaveLength(points.length - 1);
  });

  it('computes non-negative distances/times', () => {
    const r = svc.optimize(points, 'car');
    expect(r.totalDistanceKm).toBeGreaterThan(0);
    expect(r.totalTravelMin).toBeGreaterThan(0);
    r.legs.forEach((l) => expect(l.distanceKm).toBeGreaterThanOrEqual(0));
  });

  it('walking takes longer than driving for the same route', () => {
    const walk = svc.optimize(points, 'walking');
    const car = svc.optimize(points, 'car');
    expect(walk.totalTravelMin).toBeGreaterThan(car.totalTravelMin);
  });

  it('handles a single point', () => {
    const r = svc.optimize([points[0]], 'car');
    expect(r.points).toHaveLength(1);
    expect(r.legs).toHaveLength(0);
    expect(r.totalDistanceKm).toBe(0);
  });

  it('flags an over-packed day for many far-apart stops', () => {
    const far: RoutePoint[] = [
      { lat: 10.0, lng: 106.0, durationMin: 120 },
      { lat: 16.0, lng: 108.0, durationMin: 120 },
      { lat: 21.0, lng: 105.0, durationMin: 120 },
    ];
    expect(svc.optimize(far, 'car').overPacked).toBe(true);
  });
});
