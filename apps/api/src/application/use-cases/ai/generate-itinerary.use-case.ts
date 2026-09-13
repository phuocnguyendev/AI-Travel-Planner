import { Injectable, Inject, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { GeminiService } from '../../../infrastructure/external/gemini/gemini.service';
import { ITripRepository, TRIP_REPOSITORY } from '../../../domain/repositories/trip.repository.interface';

export interface IGenerateItineraryInput {
  destination: string;
  startDate: string;
  endDate: string;
  budget?: number;
  interests?: string[];
  travelStyle?: string;
  groupSize?: number;
  specialRequests?: string;
  tripId?: string;
}

@Injectable()
export class GenerateItineraryUseCase {
  constructor(
    private geminiService: GeminiService,
    @Inject(TRIP_REPOSITORY) private tripRepo: ITripRepository,
  ) {}

  async execute(userId: string, dto: IGenerateItineraryInput) {
    // Verify ownership before generating/saving into someone else's trip
    if (dto.tripId) {
      const trip = await this.tripRepo.findById(dto.tripId);
      if (!trip) throw new NotFoundException('Trip not found');
      if ((trip as any).userId !== userId) throw new ForbiddenException();
    }

    const start = new Date(dto.startDate);
    const end = new Date(dto.endDate);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) {
      throw new BadRequestException('Invalid start/end date range');
    }
    const days = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;

    const itinerary = await this.geminiService.generateItinerary({
      destination: dto.destination,
      days,
      budget: dto.budget,
      interests: dto.interests,
      travelStyle: dto.travelStyle,
      groupSize: dto.groupSize,
      specialRequirements: dto.specialRequests,
      tripId: dto.tripId,
    });

    if (dto.tripId && itinerary.days) {
      await this.tripRepo.saveItineraries(dto.tripId, itinerary.days);
    }
    return itinerary;
  }
}
