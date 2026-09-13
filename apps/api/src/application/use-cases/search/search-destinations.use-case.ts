import { Injectable, Inject } from '@nestjs/common';
import { ElasticsearchService } from '../../../infrastructure/external/search/elasticsearch.service';
import { IDestinationRepository, DESTINATION_REPOSITORY } from '../../../domain/repositories/destination.repository.interface';

export interface SearchDestinationsInput {
  query?: string;
  region?: string;
  tags?: string[];
  minRating?: number;
  page?: number;
  limit?: number;
}

@Injectable()
export class SearchDestinationsUseCase {
  constructor(
    private es: ElasticsearchService,
    @Inject(DESTINATION_REPOSITORY) private destRepo: IDestinationRepository,
  ) {}

  async execute(input: SearchDestinationsInput) {
    const page = Number(input.page) || 1;
    const limit = Number(input.limit) || 12;

    const result = await this.es.searchDestinations({
      query: input.query,
      region: input.region,
      tags: input.tags,
      minRating: input.minRating,
      from: (page - 1) * limit,
      size: limit,
    });

    if (result) {
      return {
        engine: 'elasticsearch',
        ...result,
        page,
        limit,
        totalPages: Math.ceil(result.total / limit),
      };
    }

    // Fallback: Postgres text search when ES is unavailable.
    const fallback = await this.destRepo.findAll({
      search: input.query,
      region: input.region,
      tag: input.tags?.[0],
      page,
      limit,
    });
    return {
      engine: 'postgres',
      hits: fallback.data,
      total: fallback.meta?.total ?? fallback.data.length,
      facets: { regions: [], tags: [] },
      page,
      limit,
      totalPages: fallback.meta?.totalPages ?? 1,
    };
  }
}
