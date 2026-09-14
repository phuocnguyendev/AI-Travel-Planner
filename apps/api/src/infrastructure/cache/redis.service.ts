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

  /** Cache-aside: return cached value or compute, store and return it. */
  async getOrSet<T>(key: string, ttlSec: number, fn: () => Promise<T>): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) return cached;
    const value = await fn();
    if (value !== undefined && value !== null) await this.set(key, value, ttlSec);
    return value;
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
