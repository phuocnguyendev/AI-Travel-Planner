import { Injectable, Inject, NotFoundException, ForbiddenException } from '@nestjs/common';
import { ITripRepository, TRIP_REPOSITORY } from '../../../domain/repositories/trip.repository.interface';

@Injectable()
export class GetTripUseCase {
  constructor(@Inject(TRIP_REPOSITORY) private tripRepo: ITripRepository) {}

  async execute(id: string, userId: string) {
    const trip = await this.tripRepo.findById(id);
    if (!trip) throw new NotFoundException('Trip not found');
    if ((trip as any).userId !== userId) throw new ForbiddenException();
    return trip;
  }
}
