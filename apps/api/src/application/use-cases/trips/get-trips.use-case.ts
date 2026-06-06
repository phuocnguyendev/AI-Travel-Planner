import { Injectable, Inject } from '@nestjs/common';
import { ITripRepository, TRIP_REPOSITORY } from '../../../domain/repositories/trip.repository.interface';

@Injectable()
export class GetTripsUseCase {
  constructor(@Inject(TRIP_REPOSITORY) private tripRepo: ITripRepository) {}

  async execute(userId: string) {
    return this.tripRepo.findAllByUser(userId);
  }
}
