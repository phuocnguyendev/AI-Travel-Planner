import { INestApplicationContext, Logger } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { ServerOptions } from 'socket.io';
import Redis from 'ioredis';

/**
 * Socket.IO adapter backed by Redis pub/sub so real-time events fan out across
 * multiple API instances. Falls back to the default in-memory adapter (single
 * instance) when Redis is unreachable.
 */
export class RedisIoAdapter extends IoAdapter {
  private readonly logger = new Logger(RedisIoAdapter.name);
  private adapterConstructor?: ReturnType<typeof createAdapter>;

  constructor(app: INestApplicationContext) {
    super(app);
  }

  async connectToRedis(url: string): Promise<boolean> {
    try {
      const pubClient = new Redis(url, { lazyConnect: true, maxRetriesPerRequest: 1 });
      const subClient = pubClient.duplicate();
      await pubClient.connect();
      await subClient.connect();
      this.adapterConstructor = createAdapter(pubClient, subClient);
      this.logger.log('WebSocket Redis adapter connected');
      return true;
    } catch (e) {
      this.logger.warn(`Redis adapter unavailable (${(e as Error).message}) — using in-memory adapter`);
      return false;
    }
  }

  createIOServer(port: number, options?: ServerOptions): any {
    const server = super.createIOServer(port, options);
    if (this.adapterConstructor) server.adapter(this.adapterConstructor);
    return server;
  }
}
