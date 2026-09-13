import { Injectable, BadRequestException } from '@nestjs/common';

export interface CheckBudgetInput {
  budget: number;
  days: any[];
  groupSize?: number;
}

/**
 * Deterministically sums an itinerary's estimated costs and compares against the
 * budget — no AI needed for the math, which keeps it fast and reliable.
 */
@Injectable()
export class CheckBudgetUseCase {
  execute(input: CheckBudgetInput) {
    if (!input.days?.length) throw new BadRequestException('days is required');
    const groupSize = input.groupSize && input.groupSize > 0 ? input.groupSize : 1;

    const byDay = input.days.map((d: any) => {
      const cost = (d.items || []).reduce((sum: number, it: any) => sum + (Number(it.estimatedCost) || 0), 0);
      return { day: d.day, cost };
    });
    const perPerson = byDay.reduce((s, d) => s + d.cost, 0);
    const estimatedCost = perPerson * groupSize;
    const delta = estimatedCost - input.budget;
    const overBudget = delta > 0;

    const fmt = (n: number) => `${Math.abs(n).toLocaleString('vi-VN')} VNĐ`;
    const message = overBudget
      ? `Lịch trình hiện tại có thể VƯỢT ngân sách khoảng ${fmt(delta)}. Thử nút "Rẻ hơn" để tối ưu.`
      : `Lịch trình nằm trong ngân sách, còn dư khoảng ${fmt(-delta)}.`;

    return { budget: input.budget, estimatedCost, delta, overBudget, groupSize, byDay, message };
  }
}
