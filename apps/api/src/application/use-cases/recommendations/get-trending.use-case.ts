import { Injectable, Inject } from '@nestjs/common';
import { IDestinationRepository, DESTINATION_REPOSITORY } from '../../../domain/repositories/destination.repository.interface';

@Injectable()
export class GetTrendingUseCase {
  constructor(@Inject(DESTINATION_REPOSITORY) private destRepo: IDestinationRepository) {}
  async execute(limit = 6) {
    return this.destRepo.getTrending(limit);
  }
}
