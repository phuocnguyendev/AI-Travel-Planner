import { Injectable, Inject } from '@nestjs/common';
import { ITripRepository, TRIP_REPOSITORY } from '../../../domain/repositories/trip.repository.interface';
import { GetTripUseCase } from './get-trip.use-case';

@Injectable()
export class DeleteTripUseCase {
  constructor(
    @Inject(TRIP_REPOSITORY) private tripRepo: ITripRepository,
    private getTripUseCase: GetTripUseCase,
  ) {}

  async execute(id: string, userId: string) {
    await this.getTripUseCase.execute(id, userId);
    await this.tripRepo.delete(id);
    return { message: 'Trip deleted' };
  }
}
