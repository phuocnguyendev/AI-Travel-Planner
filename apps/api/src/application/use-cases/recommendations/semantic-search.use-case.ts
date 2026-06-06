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
    if (!embedding) {
      return this.destRepo.findAll({ search: query, region, limit });
    }
    const vectorStr = `[${embedding.join(',')}]`;
    return this.destRepo.semanticSearch(vectorStr, limit, region);
  }
}
