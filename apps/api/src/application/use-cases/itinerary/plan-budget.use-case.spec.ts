import { PlanBudgetUseCase } from './plan-budget.use-case';

describe('PlanBudgetUseCase (heuristic)', () => {
  // gemini is unused by executeHeuristic
  const uc = new PlanBudgetUseCase({} as any);

  it('splits the budget into categories that sum to ~total', async () => {
    const total = 10_000_000;
    const res = await uc.executeHeuristic({ total, days: 5 });
    const sum = Object.values(res.breakdown).reduce((s, v) => s + (v as number), 0);
    // rounding to the nearest 1000 keeps the sum within a small tolerance
    expect(Math.abs(sum - total)).toBeLessThanOrEqual(5000);
    expect(res.perDay).toBe(total / 5);
    expect(res.source).toBe('heuristic');
  });

  it('falls back to heuristic when the AI call throws', async () => {
    const failing = new PlanBudgetUseCase({ planBudget: () => Promise.reject(new Error('boom')) } as any);
    const res = await failing.execute({ total: 5_000_000, days: 3 });
    expect(res.source).toBe('heuristic');
    expect(res.breakdown.hotel).toBeGreaterThan(0);
  });
});
