import { Injectable, Inject } from '@nestjs/common';
import { IDestinationRepository, DESTINATION_REPOSITORY } from '../../../domain/repositories/destination.repository.interface';

@Injectable()
export class GetDestinationsUseCase {
  constructor(@Inject(DESTINATION_REPOSITORY) private destRepo: IDestinationRepository) {}
  async execute(query: { search?: string; region?: string; tag?: string; page?: number; limit?: number }) {
    return this.destRepo.findAll(query);
  }
}
