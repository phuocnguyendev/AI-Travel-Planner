import { Injectable, Inject, NotFoundException } from '@nestjs/common';
import { IDestinationRepository, DESTINATION_REPOSITORY } from '../../../domain/repositories/destination.repository.interface';

@Injectable()
export class GetDestinationUseCase {
  constructor(@Inject(DESTINATION_REPOSITORY) private destRepo: IDestinationRepository) {}
  async execute(slug: string) {
    const dest = await this.destRepo.findBySlug(slug);
    if (!dest) throw new NotFoundException('Destination not found');
    return dest;
  }
}
