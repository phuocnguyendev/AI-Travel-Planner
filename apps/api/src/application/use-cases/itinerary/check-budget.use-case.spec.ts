import { CheckBudgetUseCase } from './check-budget.use-case';

describe('CheckBudgetUseCase', () => {
  const uc = new CheckBudgetUseCase();
  const days = [
    { day: 1, items: [{ estimatedCost: 100000 }, { estimatedCost: 200000 }] }, // 300k
    { day: 2, items: [{ estimatedCost: 150000 }] }, // 150k
  ]; // total per person = 450k

  it('detects over budget and multiplies by group size', () => {
    const res = uc.execute({ budget: 500000, days, groupSize: 2 });
    expect(res.estimatedCost).toBe(900000); // 450k * 2
    expect(res.overBudget).toBe(true);
    expect(res.delta).toBe(400000);
  });

  it('reports within budget with a positive remainder', () => {
    const res = uc.execute({ budget: 1000000, days, groupSize: 1 });
    expect(res.estimatedCost).toBe(450000);
    expect(res.overBudget).toBe(false);
    expect(res.delta).toBe(-550000);
  });

  it('breaks cost down per day', () => {
    const res = uc.execute({ budget: 1, days, groupSize: 1 });
    expect(res.byDay).toEqual([
      { day: 1, cost: 300000 },
      { day: 2, cost: 150000 },
    ]);
  });
});
