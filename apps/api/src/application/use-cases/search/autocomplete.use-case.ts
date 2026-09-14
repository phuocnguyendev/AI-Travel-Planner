import { Injectable, Inject } from '@nestjs/common';
import { ElasticsearchService } from '../../../infrastructure/external/search/elasticsearch.service';
import { IDestinationRepository, DESTINATION_REPOSITORY } from '../../../domain/repositories/destination.repository.interface';
import { RedisService } from '../../../infrastructure/cache/redis.service';

@Injectable()
export class AutocompleteUseCase {
  constructor(
    private es: ElasticsearchService,
    @Inject(DESTINATION_REPOSITORY) private destRepo: IDestinationRepository,
    private redis: RedisService,
  ) {}

  async execute(query: string, limit = 6) {
    if (!query || query.trim().length === 0) return [];
    return this.redis.getOrSet(`autocomplete:${limit}:${query.toLowerCase().trim()}`, 120, () =>
      this.resolve(query, limit),
    );
  }

  private async resolve(query: string, limit: number) {
    const suggestions = await this.es.autocomplete(query, limit);
    if (suggestions) return suggestions;

    // Fallback: prefix-ish search via Postgres.
    const fallback = await this.destRepo.findAll({ search: query, limit });
    return fallback.data.map((d: any) => ({
      name: d.name,
      slug: d.slug,
      region: d.region,
      province: d.province,
      imageUrl: d.imageUrl,
      rating: d.rating,
    }));
  }
}
