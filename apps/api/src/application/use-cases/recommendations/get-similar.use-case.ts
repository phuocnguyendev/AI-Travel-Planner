import { Injectable, Inject, NotFoundException } from '@nestjs/common';
import { IDestinationRepository, DESTINATION_REPOSITORY } from '../../../domain/repositories/destination.repository.interface';
import { SemanticSearchUseCase } from './semantic-search.use-case';

@Injectable()
export class GetSimilarUseCase {
  constructor(
    @Inject(DESTINATION_REPOSITORY) private destRepo: IDestinationRepository,
    private semanticSearch: SemanticSearchUseCase,
  ) {}

  async execute(destinationId: string, limit = 4) {
    const dest = await this.destRepo.findById(destinationId);
    if (!dest) throw new NotFoundException('Destination not found');
    const query = `${dest.name} ${dest.description} ${dest.region}`;
    const results = await this.semanticSearch.execute(query, limit + 1);
    const all = Array.isArray(results) ? results : (results as any).data || [];
    return all.filter((d: any) => d.id !== destinationId).slice(0, limit);
  }
}
