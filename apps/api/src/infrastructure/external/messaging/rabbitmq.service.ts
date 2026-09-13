import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqp from 'amqplib';

// Must match the worker's queue topology (apps/worker/queue/publisher.go).
export const EXCHANGE_EVENTS = 'travel.events';
export const ROUTING_CRAWL = 'crawl.destination';
export const ROUTING_EMBED = 'embed.generate';

/**
 * Publishes work events to RabbitMQ for the Go worker to consume. Degrades
 * gracefully: if the broker is unreachable, publishes become no-ops (logged)
 * so API requests never fail because of messaging.
 */
@Injectable()
export class RabbitMQService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitMQService.name);
  private readonly url: string;
  private connection: amqp.ChannelModel | null = null;
  private channel: amqp.Channel | null = null;
  private connecting = false;

  constructor(private config: ConfigService) {
    this.url = this.config.get<string>('RABBITMQ_URL') || 'amqp://guest:guest@localhost:5672/';
  }

  async onModuleInit() {
    await this.connect().catch(() => {
      this.logger.warn('RabbitMQ not reachable at startup — publishes will retry lazily');
    });
  }

  async onModuleDestroy() {
    try {
      await this.channel?.close();
      await this.connection?.close();
    } catch {
      /* ignore */
    }
  }

  private async connect(): Promise<void> {
    if (this.channel || this.connecting) return;
    this.connecting = true;
    try {
      const connection = await amqp.connect(this.url);
      const channel = await connection.createChannel();
      await channel.assertExchange(EXCHANGE_EVENTS, 'topic', { durable: true });

      connection.on('error', (e) => this.logger.warn(`RabbitMQ connection error: ${e.message}`));
      connection.on('close', () => {
        this.logger.warn('RabbitMQ connection closed');
        this.connection = null;
        this.channel = null;
      });

      this.connection = connection;
      this.channel = channel;
      this.logger.log('Connected to RabbitMQ');
    } finally {
      this.connecting = false;
    }
  }

  private async publish(routingKey: string, type: string, payload: any): Promise<boolean> {
    try {
      if (!this.channel) await this.connect();
      if (!this.channel) return false;
      const body = Buffer.from(JSON.stringify({ type, payload }));
      return this.channel.publish(EXCHANGE_EVENTS, routingKey, body, {
        persistent: true,
        contentType: 'application/json',
      });
    } catch (e) {
      this.logger.warn(`Failed to publish ${type}: ${(e as Error).message}`);
      return false;
    }
  }

  publishCrawl(slug: string, id: string) {
    return this.publish(ROUTING_CRAWL, 'crawl_destination', { destinationSlug: slug, destinationId: id });
  }

  publishEmbed(entityType: string, entityId: string, text = '') {
    return this.publish(ROUTING_EMBED, 'generate_embedding', { entityType, entityId, text });
  }
}
