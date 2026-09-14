import { ItineraryValidationService } from './itinerary-validation.service';
import { ConstraintModel } from '../../domain/planning/constraint.model';

describe('ItineraryValidationService', () => {
  const svc = new ItineraryValidationService();

  it('passes a simple valid itinerary', () => {
    const days = [{ day: 1, items: [{ name: 'A', time: '09:00', estimatedCost: 100000 }, { name: 'B', time: '12:00', estimatedCost: 200000 }] }];
    const res = svc.validate(days as any, {} as ConstraintModel);
    expect(res.valid).toBe(true);
    expect(res.violations.filter((v) => v.severity === 'error')).toHaveLength(0);
  });

  it('flags TRAVEL_TIME when the gap is too small for the distance', () => {
    const days = [{
      day: 1,
      items: [
        { name: 'Far A', time: '10:00', duration: 0, lat: 16.05, lng: 108.22 },
        { name: 'Far B', time: '10:15', lat: 16.20, lng: 108.40 }, // ~25km in 15 min
      ],
    }];
    const res = svc.validate(days as any, { transportPreference: ['walking'] } as ConstraintModel);
    expect(res.violations.some((v) => v.type === 'TRAVEL_TIME' && v.severity === 'error')).toBe(true);
    expect(res.valid).toBe(false);
  });

  it('flags WALKING_DISTANCE over the daily limit', () => {
    const days = [{
      day: 1,
      items: [
        { name: 'A', time: '08:00', lat: 16.00, lng: 108.00 },
        { name: 'B', time: '18:00', lat: 16.10, lng: 108.10 }, // ~15km apart
      ],
    }];
    const res = svc.validate(days as any, { walking: { maxKmPerDay: 5 } } as ConstraintModel);
    expect(res.violations.some((v) => v.type === 'WALKING_DISTANCE')).toBe(true);
  });

  it('flags BUDGET over the max (times travelers)', () => {
    const days = [{ day: 1, items: [{ name: 'X', time: '09:00', estimatedCost: 3000000 }] }];
    const res = svc.validate(days as any, { budget: { currency: 'VND', max: 5000000 }, travelers: 2 } as ConstraintModel);
    expect(res.violations.some((v) => v.type === 'BUDGET')).toBe(true); // 3M*2 = 6M > 5M
  });

  it('flags ACTIVITY_DENSITY over max and SCHEDULE too early', () => {
    const days = [{ day: 1, items: [
      { name: 'A', time: '06:00' }, { name: 'B', time: '08:00' }, { name: 'C', time: '10:00' },
    ] }];
    const res = svc.validate(days as any, { maxActivitiesPerDay: 2, schedule: { earliestStartTime: '08:00' } } as ConstraintModel);
    expect(res.violations.some((v) => v.type === 'ACTIVITY_DENSITY')).toBe(true);
    expect(res.violations.some((v) => v.type === 'SCHEDULE')).toBe(true);
  });

  it('flags AVOID places and DUPLICATE (warning)', () => {
    const days = [{ day: 1, items: [{ name: 'Chợ đêm', time: '19:00' }, { name: 'Cho dem', time: '20:00' }] }];
    const res = svc.validate(days as any, { avoid: ['chợ đêm'] } as ConstraintModel);
    expect(res.violations.some((v) => v.type === 'AVOID' && v.severity === 'error')).toBe(true);
    expect(res.violations.some((v) => v.type === 'DUPLICATE' && v.severity === 'warning')).toBe(true);
  });
});
