import { Injectable, Inject } from '@nestjs/common';
import { IDestinationRepository, DESTINATION_REPOSITORY } from '../../../domain/repositories/destination.repository.interface';

@Injectable()
export class GetDestinationPlacesUseCase {
  constructor(@Inject(DESTINATION_REPOSITORY) private destRepo: IDestinationRepository) {}
  async execute(slug: string) {
    return this.destRepo.getPlacesBySlug(slug);
  }
}
