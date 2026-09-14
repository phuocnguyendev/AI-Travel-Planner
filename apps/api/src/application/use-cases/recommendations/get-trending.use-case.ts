import { Injectable, Inject } from '@nestjs/common';
import { IDestinationRepository, DESTINATION_REPOSITORY } from '../../../domain/repositories/destination.repository.interface';
import { RedisService } from '../../../infrastructure/cache/redis.service';

@Injectable()
export class GetTrendingUseCase {
  constructor(
    @Inject(DESTINATION_REPOSITORY) private destRepo: IDestinationRepository,
    private redis: RedisService,
  ) {}
  async execute(limit = 6) {
    // Trending changes slowly — cache for 5 minutes.
    return this.redis.getOrSet(`trending:${limit}`, 300, () => this.destRepo.getTrending(limit));
  }
}
