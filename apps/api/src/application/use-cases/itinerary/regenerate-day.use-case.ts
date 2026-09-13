import { Injectable } from '@nestjs/common';
import { GeminiService } from '../../../infrastructure/external/gemini/gemini.service';

export interface RegenerateDayInput {
  destination: string;
  totalDays: number;
  day: number;
  budget?: number;
  interests?: string[];
  travelStyle?: string;
  groupSize?: number;
  currentDays?: any[]; // full itinerary, used to avoid repeating places
}

@Injectable()
export class RegenerateDayUseCase {
  constructor(private gemini: GeminiService) {}

  async execute(input: RegenerateDayInput) {
    // Collect place names from other days so the new day doesn't repeat them.
    const avoidPlaces: string[] = [];
    for (const d of input.currentDays || []) {
      if (d?.day === input.day) continue;
      for (const item of d?.items || []) if (item?.name) avoidPlaces.push(item.name);
    }

    const day = await this.gemini.regenerateDay({
      destination: input.destination,
      totalDays: input.totalDays,
      day: input.day,
      budget: input.budget,
      interests: input.interests,
      travelStyle: input.travelStyle,
      groupSize: input.groupSize,
      avoidPlaces,
    });
    return { day };
  }
}
