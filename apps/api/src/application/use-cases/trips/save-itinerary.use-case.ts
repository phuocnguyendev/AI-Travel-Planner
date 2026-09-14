import { Injectable, Inject, NotFoundException, ForbiddenException } from '@nestjs/common';
import { ITripRepository, TRIP_REPOSITORY } from '../../../domain/repositories/trip.repository.interface';

@Injectable()
export class SaveItineraryUseCase {
  constructor(@Inject(TRIP_REPOSITORY) private tripRepo: ITripRepository) {}

  private async assertOwner(tripId: string, userId: string) {
    const trip = await this.tripRepo.findById(tripId);
    if (!trip) throw new NotFoundException('Trip not found');
    if ((trip as any).userId !== userId) throw new ForbiddenException();
    return trip;
  }

  /** Persist the current itinerary AND snapshot it as a new version. */
  async execute(tripId: string, userId: string, days: any[], label?: string) {
    await this.assertOwner(tripId, userId);
    const trip = await this.tripRepo.saveItineraries(tripId, days);
    const version = await this.tripRepo.createVersion(tripId, days, label);
    return { trip, version: { id: version.id, version: version.version, label: version.label } };
  }
}
