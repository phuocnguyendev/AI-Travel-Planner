import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable, of } from 'rxjs';
import { tap } from 'rxjs/operators';
import { RedisService } from '../../infrastructure/cache/redis.service';

const TTL_SEC = 24 * 3600;

/**
 * Idempotency (R3): a POST carrying an `Idempotency-Key` header returns the
 * stored result of the first successful call instead of re-running it — prevents
 * duplicate trips / versions / expensive AI jobs on retries. No-op without Redis
 * or without the header (fail-open).
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(private redis: RedisService) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<any>> {
    if (context.getType() !== 'http') return next.handle();
    const req = context.switchToHttp().getRequest();
    if (req.method !== 'POST') return next.handle();

    const key = req.headers['idempotency-key'];
    if (!key || typeof key !== 'string') return next.handle();

    const userId = req.user?.id || 'anon';
    const cacheKey = `idem:${userId}:${key}`;

    const cached = await this.redis.get<any>(cacheKey);
    if (cached !== null) return of(cached);

    return next.handle().pipe(
      tap((body) => {
        // Fire-and-forget store of the raw controller result.
        void this.redis.set(cacheKey, body, TTL_SEC);
      }),
    );
  }
}
