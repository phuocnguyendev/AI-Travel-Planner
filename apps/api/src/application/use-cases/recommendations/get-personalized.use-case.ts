import { Injectable, Inject } from '@nestjs/common';
import { IUserRepository, USER_REPOSITORY } from '../../../domain/repositories/user.repository.interface';
import { SemanticSearchUseCase } from './semantic-search.use-case';
import { GetTrendingUseCase } from './get-trending.use-case';

@Injectable()
export class GetPersonalizedUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private userRepo: IUserRepository,
    private semanticSearch: SemanticSearchUseCase,
    private getTrending: GetTrendingUseCase,
  ) {}

  async execute(userId: string) {
    const trips = await this.userRepo.getTrips(userId);
    if (!trips.length) return this.getTrending.execute(6);

    const query = trips.slice(0, 5).map((t: any) => `${t.title} ${t.description || ''}`).join(' ');
    const results = await this.semanticSearch.execute(query, 6);
    return Array.isArray(results) ? results : (results as any).data || [];
  }
}
