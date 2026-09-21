import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

/**
 * Thin Redis cache + counter helper. Degrades gracefully: if Redis is
 * unreachable, reads miss and writes are no-ops so nothing breaks.
 */
@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private enabled = false;

  constructor(private config: ConfigService) {
    const url = this.config.get<string>('REDIS_URL') || 'redis://localhost:6379';
    try {
      this.client = new Redis(url, { lazyConnect: true, maxRetriesPerRequest: 1, enableOfflineQueue: false });
      this.client.on('error', () => { this.enabled = false; });
    } catch {
      this.client = null;
    }
  }

  async onModuleInit() {
    if (!this.client) return;
    try {
      await this.client.connect();
      this.enabled = true;
      this.logger.log('Connected to Redis (cache)');
    } catch {
      this.enabled = false;
      this.logger.warn('Redis cache unavailable — running without cache');
    }
  }

  async onModuleDestroy() {
    try { await this.client?.quit(); } catch { /* ignore */ }
  }

  async get<T>(key: string): Promise<T | null> {
    if (!this.enabled || !this.client) return null;
    try {
      const raw = await this.client.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch { return null; }
  }

  async set(key: string, value: any, ttlSec: number): Promise<void> {
    if (!this.enabled || !this.client) return;
    try { await this.client.set(key, JSON.stringify(value), 'EX', ttlSec); } catch { /* ignore */ }
  }

  async del(key: string): Promise<void> {
    if (!this.enabled || !this.client) return;
    try { await this.client.del(key); } catch { /* ignore */ }
  }

  /**
   * Remaining TTL for a key, in seconds. Mirrors Redis semantics:
   *  >= 0  seconds left,
   *  -1    key exists but has no expiry,
   *  -2    key does not exist (or cache is unavailable).
   */
  async ttl(key: string): Promise<number> {
    if (!this.enabled || !this.client) return -2;
    try { return await this.client.ttl(key); } catch { return -2; }
  }

  /** Cache-aside: return cached value or compute, store and return it. */
  async getOrSet<T>(key: string, ttlSec: number, fn: () => Promise<T>): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) return cached;
    const value = await fn();
    if (value !== undefined && value !== null) await this.set(key, value, ttlSec);
    return value;
  }

  /**
   * Cache-aside variant that also reports whether the value came from cache and
   * the TTL to associate with it. Callers can use this to expose accurate
   * cache/live status and a correct `expiresAt` without guessing.
   *  - On a hit: `hit` is true and `ttlSec` is the remaining Redis TTL
   *    (falls back to the requested TTL if the key has no expiry / is unknown).
   *  - On a miss: `hit` is false and `ttlSec` is the TTL the value was stored with.
   */
  async getOrSetWithMeta<T>(
    key: string,
    ttlSec: number,
    fn: () => Promise<T>,
  ): Promise<{ value: T; hit: boolean; ttlSec: number }> {
    const cached = await this.get<T>(key);
    if (cached !== null) {
      const remaining = await this.ttl(key);
      return { value: cached, hit: true, ttlSec: remaining >= 0 ? remaining : ttlSec };
    }
    const value = await fn();
    if (value !== undefined && value !== null) await this.set(key, value, ttlSec);
    return { value, hit: false, ttlSec };
  }

  /** Increment a fixed-window counter; returns the current count (0 when Redis is off = no limiting). */
  async incrWindow(key: string, windowSec: number): Promise<number> {
    if (!this.enabled || !this.client) return 0;
    try {
      const count = await this.client.incr(key);
      if (count === 1) await this.client.expire(key, windowSec);
      return count;
    } catch { return 0; }
  }
}
