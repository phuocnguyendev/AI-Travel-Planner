import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqp from 'amqplib';
import { RealtimeGateway } from '../../realtime/realtime.gateway';
import { EXCHANGE_EVENTS } from './rabbitmq.service';

const NOTIFY_QUEUE = 'travel.notify';

/**
 * Consumes notify.# events published by the Go worker (e.g. crawl_done) and
 * broadcasts them to connected clients over WebSocket. This closes the
 * worker → RabbitMQ → API → WebSocket loop. Degrades gracefully if the broker
 * is unavailable.
 */
@Injectable()
export class NotificationConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationConsumer.name);
  private readonly url: string;
  private connection: amqp.ChannelModel | null = null;
  private channel: amqp.Channel | null = null;

  constructor(private config: ConfigService, private gateway: RealtimeGateway) {
    this.url = this.config.get<string>('RABBITMQ_URL') || 'amqp://guest:guest@localhost:5672/';
  }

  async onModuleInit() {
    try {
      this.connection = await amqp.connect(this.url);
      this.channel = await this.connection.createChannel();
      await this.channel.assertExchange(EXCHANGE_EVENTS, 'topic', { durable: true });
      await this.channel.assertQueue(NOTIFY_QUEUE, { durable: true });
      await this.channel.bindQueue(NOTIFY_QUEUE, EXCHANGE_EVENTS, 'notify.#');
      await this.channel.consume(NOTIFY_QUEUE, (msg) => this.handle(msg), { noAck: false });
      this.logger.log('Listening for notify.# events');
    } catch (e) {
      this.logger.warn(`RabbitMQ notify consumer disabled (${(e as Error).message})`);
    }
  }

  async onModuleDestroy() {
    try {
      await this.channel?.close();
      await this.connection?.close();
    } catch {
      /* ignore */
    }
  }

  private handle(msg: amqp.ConsumeMessage | null) {
    if (!msg || !this.channel) return;
    try {
      const parsed = JSON.parse(msg.content.toString());
      const payload = parsed.payload || {};
      const event = payload.event || 'update';
      const message =
        payload.message ||
        (event === 'crawl_done' ? `Dữ liệu điểm đến "${payload.slug}" vừa được cập nhật` : 'Có cập nhật mới');
      this.gateway.broadcast('system:update', {
        type: event,
        slug: payload.slug,
        message,
        at: new Date().toISOString(),
      });
      this.channel.ack(msg);
    } catch (e) {
      this.logger.warn(`Bad notify message: ${(e as Error).message}`);
      this.channel.nack(msg, false, false);
    }
  }
}
