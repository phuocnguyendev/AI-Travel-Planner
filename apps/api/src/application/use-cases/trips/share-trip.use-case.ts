import { Injectable, Inject, NotFoundException, ForbiddenException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { ITripRepository, TRIP_REPOSITORY } from '../../../domain/repositories/trip.repository.interface';

@Injectable()
export class ShareTripUseCase {
  constructor(@Inject(TRIP_REPOSITORY) private tripRepo: ITripRepository) {}

  /** Returns (creating if needed) the public share id for a trip the user owns. */
  async execute(tripId: string, userId: string) {
    const trip = await this.tripRepo.findById(tripId);
    if (!trip) throw new NotFoundException('Trip not found');
    if ((trip as any).userId !== userId) throw new ForbiddenException();

    let shareId = (trip as any).shareId;
    if (!shareId) {
      shareId = randomUUID();
      await this.tripRepo.setShareId(tripId, shareId);
    }
    return { shareId, path: `/shared/${shareId}` };
  }
}

@Injectable()
export class GetSharedTripUseCase {
  constructor(@Inject(TRIP_REPOSITORY) private tripRepo: ITripRepository) {}

  /** Public, read-only view of a shared trip. No auth. */
  async execute(shareId: string) {
    const trip: any = await this.tripRepo.findByShareId(shareId);
    if (!trip) throw new NotFoundException('Shared trip not found');
    return {
      title: trip.title,
      description: trip.description,
      startDate: trip.startDate,
      endDate: trip.endDate,
      budget: trip.budget,
      status: trip.status,
      ownerName: trip.user?.name ?? null,
      itineraries: trip.itineraries ?? [],
    };
  }
}
