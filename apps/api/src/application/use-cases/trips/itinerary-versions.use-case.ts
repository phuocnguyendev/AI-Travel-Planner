import { Injectable, Inject, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { ITripRepository, TRIP_REPOSITORY } from '../../../domain/repositories/trip.repository.interface';

@Injectable()
export class ItineraryVersionsUseCase {
  constructor(@Inject(TRIP_REPOSITORY) private tripRepo: ITripRepository) {}

  private async assertOwner(tripId: string, userId: string) {
    const trip = await this.tripRepo.findById(tripId);
    if (!trip) throw new NotFoundException('Trip not found');
    if ((trip as any).userId !== userId) throw new ForbiddenException();
  }

  async list(tripId: string, userId: string) {
    await this.assertOwner(tripId, userId);
    return this.tripRepo.getVersions(tripId);
  }

  async restore(tripId: string, userId: string, versionId: string) {
    await this.assertOwner(tripId, userId);
    const version = await this.tripRepo.getVersion(tripId, versionId);
    if (!version) throw new NotFoundException('Version not found');
    const days = (version as any).data;
    if (!Array.isArray(days)) throw new BadRequestException('Version has no itinerary data');
    const trip = await this.tripRepo.saveItineraries(tripId, days);
    // Record the restore as a new version for a clean audit trail.
    await this.tripRepo.createVersion(tripId, days, `Khôi phục từ v${(version as any).version}`);
    return trip;
  }
}
