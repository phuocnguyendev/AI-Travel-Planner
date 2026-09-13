import { Injectable, Inject, Logger } from '@nestjs/common';
import { IDestinationRepository, DESTINATION_REPOSITORY } from '../../../domain/repositories/destination.repository.interface';
import { GeminiService } from '../../../infrastructure/external/gemini/gemini.service';

@Injectable()
export class SemanticSearchUseCase {
  private readonly logger = new Logger(SemanticSearchUseCase.name);

  constructor(
    @Inject(DESTINATION_REPOSITORY) private destRepo: IDestinationRepository,
    private geminiService: GeminiService,
  ) {}

  async execute(query: string, limit = 6, region?: string) {
    const embedding = await this.geminiService.getEmbedding(query);

    if (embedding) {
      const vectorStr = `[${embedding.join(',')}]`;
      const results = await this.destRepo.semanticSearch(vectorStr, limit, region);
      // Vector search only matches rows that already have embeddings. If none do
      // yet (e.g. before the worker backfills them), degrade to text search
      // instead of returning an empty list.
      if (results.length > 0) return results;
      this.logger.warn('Vector search returned no rows — falling back to text search');
    }

    // Always return a plain array so the shape matches the vector-search branch.
    const fallback = await this.destRepo.findAll({ search: query, region, limit });
    return fallback.data;
  }
}
