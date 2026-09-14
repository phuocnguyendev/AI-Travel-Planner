import { ScoringService } from './scoring.service';
import { ItineraryValidationService } from './itinerary-validation.service';

describe('ScoringService', () => {
  const scorer = new ScoringService();
  const validator = new ItineraryValidationService();

  const days = [
    { day: 1, items: [
      { name: 'Bãi biển Mỹ Khê', time: '08:00', estimatedCost: 0 },
      { name: 'Cầu Rồng', time: '10:00', estimatedCost: 0 },
      { name: 'Hải sản', time: '12:00', estimatedCost: 300000 },
      { name: 'Bảo tàng', time: '15:00', estimatedCost: 40000 },
    ] },
  ];

  it('produces an overall score and all dimensions in 0..100', () => {
    const res = scorer.score(days as any, { interests: ['biển'] } as any);
    expect(res.overall).toBeGreaterThanOrEqual(0);
    expect(res.overall).toBeLessThanOrEqual(100);
    Object.values(res.dimensions).forEach((v) => {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(100);
    });
    expect(res.explanation.length).toBeGreaterThan(0);
  });

  it('lowers constraintSatisfaction when validation has errors', () => {
    const c = { budget: { currency: 'VND', max: 100000 }, travelers: 1 } as any;
    const validation = validator.validate(days as any, c); // 340k > 100k → BUDGET error
    const res = scorer.score(days as any, c, validation);
    expect(res.dimensions.constraintSatisfaction).toBeLessThan(100);
    expect(res.dimensions.budget).toBeLessThan(60);
  });

  it('rewards interest matches in preferenceMatch', () => {
    const hi = scorer.score(days as any, { interests: ['biển'] } as any).dimensions.preferenceMatch;
    const lo = scorer.score(days as any, { interests: ['trekking'] } as any).dimensions.preferenceMatch;
    expect(hi).toBeGreaterThan(lo);
  });
});
