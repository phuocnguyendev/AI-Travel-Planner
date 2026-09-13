import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ElasticsearchService } from '../../../infrastructure/external/search/elasticsearch.service';
import { DestinationPrismaRepository } from '../../../infrastructure/database/repositories/destination.prisma-repository';

/**
 * Rebuilds the Elasticsearch indices from the Postgres source of truth.
 * This is the primary way to populate ES (run after seeding).
 */
@Injectable()
export class ReindexUseCase {
  constructor(
    private es: ElasticsearchService,
    private destRepo: DestinationPrismaRepository,
  ) {}

  async execute() {
    if (!this.es.isEnabled()) {
      throw new ServiceUnavailableException('Elasticsearch is not available');
    }
    await this.es.ensureIndices();

    const destinations = await this.destRepo.findAllForIndex();
    const places = await this.destRepo.findAllPlacesForIndex();

    const indexedDestinations = await this.es.bulkIndexDestinations(destinations);
    const indexedPlaces = await this.es.bulkIndexPlaces(places);

    return {
      message: 'Reindex complete',
      indexedDestinations,
      indexedPlaces,
    };
  }
}
