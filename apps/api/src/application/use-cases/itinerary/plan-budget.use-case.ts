import { Injectable, BadRequestException } from '@nestjs/common';
import { GeminiService } from '../../../infrastructure/external/gemini/gemini.service';

export interface PlanBudgetInput {
  total: number;
  days: number;
  groupSize?: number;
  travelStyle?: string;
}

// Sensible default split used as a fallback when the AI call fails.
const DEFAULT_SPLIT = { hotel: 0.35, food: 0.2, transportation: 0.15, activities: 0.2, emergency: 0.1 };

@Injectable()
export class PlanBudgetUseCase {
  async executeHeuristic(input: PlanBudgetInput) {
    const round = (x: number) => Math.round(x / 1000) * 1000;
    const breakdown = {
      hotel: round(input.total * DEFAULT_SPLIT.hotel),
      food: round(input.total * DEFAULT_SPLIT.food),
      transportation: round(input.total * DEFAULT_SPLIT.transportation),
      activities: round(input.total * DEFAULT_SPLIT.activities),
      emergency: round(input.total * DEFAULT_SPLIT.emergency),
    };
    return {
      source: 'heuristic',
      breakdown,
      perDay: Math.round(input.total / Math.max(1, input.days)),
      notes: ['Phân bổ theo tỉ lệ chuẩn; điều chỉnh theo nhu cầu thực tế.'],
    };
  }

  constructor(private gemini: GeminiService) {}

  async execute(input: PlanBudgetInput) {
    if (!input.total || input.total <= 0) throw new BadRequestException('total must be positive');
    if (!input.days || input.days <= 0) throw new BadRequestException('days must be positive');
    try {
      const ai = await this.gemini.planBudget(input);
      return { source: 'ai', ...ai };
    } catch {
      return this.executeHeuristic(input);
    }
  }
}
