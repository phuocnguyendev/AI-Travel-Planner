import { Injectable, Inject } from '@nestjs/common';
import { ITripRepository, TRIP_REPOSITORY } from '../../../domain/repositories/trip.repository.interface';

@Injectable()
export class CreateTripUseCase {
  constructor(@Inject(TRIP_REPOSITORY) private tripRepo: ITripRepository) {}

  async execute(userId: string, dto: {
    title: string;
    description?: string;
    startDate: string;
    endDate: string;
    budget?: number;
  }) {
    return this.tripRepo.create({
      ...dto,
      userId,
      startDate: new Date(dto.startDate),
      endDate: new Date(dto.endDate),
    });
  }
}
