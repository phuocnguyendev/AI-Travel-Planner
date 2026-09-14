import { Injectable, CanActivate, ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { RedisService } from '../../infrastructure/cache/redis.service';

const MAX_PER_HOUR = 30;

/**
 * Per-user hourly limit for expensive AI endpoints (Gemini calls), backed by
 * Redis. No-op when Redis is unavailable (incrWindow returns 0).
 */
@Injectable()
export class AiRateLimitGuard implements CanActivate {
  constructor(private redis: RedisService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const who = req.user?.id || req.ip || 'anon';
    const key = `ratelimit:ai:${who}`;
    const count = await this.redis.incrWindow(key, 3600);
    if (count > MAX_PER_HOUR) {
      throw new HttpException(
        `Đã vượt giới hạn AI (${MAX_PER_HOUR}/giờ). Vui lòng thử lại sau.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }
}
