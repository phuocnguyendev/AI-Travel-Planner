import { Injectable, Inject, NotFoundException, ForbiddenException } from '@nestjs/common';
import { ITripRepository, TRIP_REPOSITORY } from '../../../domain/repositories/trip.repository.interface';

@Injectable()
export class SetTripCitiesUseCase {
  constructor(@Inject(TRIP_REPOSITORY) private tripRepo: ITripRepository) {}

  async execute(tripId: string, userId: string, cities: any[]) {
    const trip = await this.tripRepo.findById(tripId);
    if (!trip) throw new NotFoundException('Trip not found');
    if ((trip as any).userId !== userId) throw new ForbiddenException();
    return this.tripRepo.setCities(tripId, cities || []);
  }
}
