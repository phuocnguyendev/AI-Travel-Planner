import { Injectable, Inject } from '@nestjs/common';
import { ITripRepository, TRIP_REPOSITORY } from '../../../domain/repositories/trip.repository.interface';
import { GetTripUseCase } from './get-trip.use-case';

@Injectable()
export class UpdateTripUseCase {
  constructor(
    @Inject(TRIP_REPOSITORY) private tripRepo: ITripRepository,
    private getTripUseCase: GetTripUseCase,
  ) {}

  async execute(id: string, userId: string, dto: any) {
    await this.getTripUseCase.execute(id, userId);
    return this.tripRepo.update(id, {
      ...dto,
      ...(dto.startDate && { startDate: new Date(dto.startDate) }),
      ...(dto.endDate && { endDate: new Date(dto.endDate) }),
    });
  }
}
