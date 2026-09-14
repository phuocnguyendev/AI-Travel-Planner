import { RepairService } from './repair.service';
import { ItineraryValidationService } from './itinerary-validation.service';

describe('RepairService.rescheduleForTravelTime', () => {
  const repair = new RepairService();
  const validator = new ItineraryValidationService();

  it('pushes later times so travel time fits, resolving TRAVEL_TIME violations', () => {
    const days = [{
      day: 1,
      title: '', theme: '',
      items: [
        { name: 'A', time: '10:00', duration: 0, estimatedCost: 0, description: '', type: 'attraction', lat: 16.05, lng: 108.22 },
        { name: 'B', time: '10:10', estimatedCost: 0, description: '', type: 'attraction', lat: 16.20, lng: 108.40 },
      ],
    }];

    const before = validator.validate(days as any, { transportPreference: ['car'] } as any);
    expect(before.violations.some((v) => v.type === 'TRAVEL_TIME')).toBe(true);

    const fixed = repair.rescheduleForTravelTime(days as any, { transportPreference: ['car'] } as any);
    const after = validator.validate(fixed as any, { transportPreference: ['car'] } as any);
    expect(after.violations.some((v) => v.type === 'TRAVEL_TIME')).toBe(false);
    // Second item was moved later than its original 10:10.
    expect(fixed[0].items[1].time > '10:10').toBe(true);
  });

  it('leaves a feasible day unchanged', () => {
    const days = [{
      day: 1, title: '', theme: '',
      items: [
        { name: 'A', time: '09:00', duration: 30, estimatedCost: 0, description: '', type: 'x', lat: 16.05, lng: 108.22 },
        { name: 'B', time: '14:00', estimatedCost: 0, description: '', type: 'x', lat: 16.06, lng: 108.23 },
      ],
    }];
    const fixed = repair.rescheduleForTravelTime(days as any, {} as any);
    expect(fixed[0].items[1].time).toBe('14:00');
  });
});
