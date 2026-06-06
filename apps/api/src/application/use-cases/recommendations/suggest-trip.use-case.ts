import { Injectable } from '@nestjs/common';
import { SemanticSearchUseCase } from './semantic-search.use-case';
import { GeminiService } from '../../../infrastructure/external/gemini/gemini.service';

@Injectable()
export class SuggestTripUseCase {
  constructor(
    private semanticSearch: SemanticSearchUseCase,
    private geminiService: GeminiService,
  ) {}

  async execute(preferences: { interests: string[]; budget?: number; days?: number; groupSize?: number }) {
    const query = preferences.interests.join(' ') + ' Vietnam travel';
    const destinations = await this.semanticSearch.execute(query, 5);
    const destList = Array.isArray(destinations) ? destinations : (destinations as any).data || [];
    return this.geminiService.suggestTrips(destList, preferences);
  }
}
