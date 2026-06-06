import { Injectable, Inject } from '@nestjs/common';
import { GeminiService } from '../../../infrastructure/external/gemini/gemini.service';
import { ITripRepository, TRIP_REPOSITORY } from '../../../domain/repositories/trip.repository.interface';

@Injectable()
export class GenerateItineraryUseCase {
  constructor(
    private geminiService: GeminiService,
    @Inject(TRIP_REPOSITORY) private tripRepo: ITripRepository,
  ) {}

  async execute(dto: {
    destination: string;
    days: number;
    budget?: number;
    interests?: string[];
    travelStyle?: string;
    groupSize?: number;
    specialRequirements?: string;
    tripId?: string;
  }) {
    const itinerary = await this.geminiService.generateItinerary(dto);
    if (dto.tripId && itinerary.days) {
      await this.tripRepo.saveItineraries(dto.tripId, itinerary.days);
    }
    return itinerary;
  }
}
