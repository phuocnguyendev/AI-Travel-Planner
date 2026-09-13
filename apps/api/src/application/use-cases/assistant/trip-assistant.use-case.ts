import { Injectable, BadRequestException } from '@nestjs/common';
import { GeminiService } from '../../../infrastructure/external/gemini/gemini.service';

export interface TripAssistantInput {
  days: any[];
  message: string;
  context?: string;
}

/**
 * Reads the user's current itinerary and proposes edits in response to a
 * natural-language message, instead of generating a brand-new plan.
 */
@Injectable()
export class TripAssistantUseCase {
  constructor(private gemini: GeminiService) {}

  async execute(input: TripAssistantInput) {
    if (!input.message?.trim()) throw new BadRequestException('message is required');
    const res = await this.gemini.assistant(input.days || [], input.message, input.context);
    return {
      reply: res.reply,
      suggestedDays: res.suggestedDays ?? null,
      hasChanges: !!res.suggestedDays,
    };
  }
}
