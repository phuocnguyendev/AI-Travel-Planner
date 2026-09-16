import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqp from 'amqplib';
import { RealtimeGateway } from '../../realtime/realtime.gateway';
import {
  PAYMENT_EXCHANGE,
  PAYMENT_ROUTING_ALL,
  PaymentEvent,
} from './payment.types';

const PAYMENT_QUEUE = 'travel.payment.events';

/**
 * Lắng nghe sự kiện `payment.#` do Payment Service (Go) phát ra và phản ứng ở
 * phía Travel API: đẩy realtime cho đúng user (mở khoá gói/đơn hàng, thông báo).
 * Đóng vòng lặp Payment → RabbitMQ → API → WebSocket.
 *
 * - manual ack: chỉ ack khi xử lý xong; lỗi → nack không requeue → về DLQ
 *   (payment.dlx → payment.dead) để không loop vô hạn.
 * - Suy biến an toàn: nếu broker không có, consumer tự tắt, API vẫn chạy.
 */
@Injectable()
export class PaymentEventConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PaymentEventConsumer.name);
  private readonly url: string;
  private connection: amqp.ChannelModel | null = null;
  private channel: amqp.Channel | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly realtime: RealtimeGateway,
  ) {
    this.url =
      this.config.get<string>('RABBITMQ_URL') ||
      'amqp://guest:guest@localhost:5672/';
  }

  async onModuleInit() {
    try {
      this.connection = await amqp.connect(this.url);
      this.channel = await this.connection.createChannel();
      await this.channel.assertExchange(PAYMENT_EXCHANGE, 'topic', { durable: true });
      // Queue trỏ dead-letter về DLX của Payment Service.
      await this.channel.assertQueue(PAYMENT_QUEUE, {
        durable: true,
        deadLetterExchange: 'payment.dlx',
      });
      await this.channel.bindQueue(PAYMENT_QUEUE, PAYMENT_EXCHANGE, PAYMENT_ROUTING_ALL);
      await this.channel.prefetch(10);
      await this.channel.consume(PAYMENT_QUEUE, (msg) => this.handle(msg), { noAck: false });
      this.logger.log(`Listening for ${PAYMENT_ROUTING_ALL} events`);
    } catch (e) {
      this.logger.warn(`Payment consumer disabled (${(e as Error).message})`);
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
      const evt = JSON.parse(msg.content.toString()) as PaymentEvent;
      this.dispatch(evt);
      this.channel.ack(msg);
    } catch (e) {
      this.logger.warn(`Bad payment event: ${(e as Error).message}`);
      this.channel.nack(msg, false, false); // → DLQ, không requeue
    }
  }

  /** Ánh xạ sự kiện payment → hành động nghiệp vụ phía Travel. */
  private dispatch(evt: PaymentEvent) {
    this.logger.log(`payment event ${evt.event} order=${evt.orderId} user=${evt.userId}`);
    switch (evt.event) {
      case 'payment.paid':
        // TODO(nghiệp vụ): mở khoá gói/đơn hàng theo evt.orderId ở đây.
        this.realtime.emitToUser(evt.userId, 'payment:update', {
          status: 'PAID',
          orderId: evt.orderId,
          amount: evt.amount,
          currency: evt.currency,
          message: 'Thanh toán thành công',
          at: evt.at,
        });
        break;
      case 'payment.failed':
        this.realtime.emitToUser(evt.userId, 'payment:update', {
          status: 'FAILED',
          orderId: evt.orderId,
          message: 'Thanh toán thất bại',
          at: evt.at,
        });
        break;
      case 'payment.refunded':
        this.realtime.emitToUser(evt.userId, 'payment:update', {
          status: 'REFUNDED',
          orderId: evt.orderId,
          amount: evt.amount,
          message: 'Đã hoàn tiền',
          at: evt.at,
        });
        break;
      case 'payment.expired':
        this.realtime.emitToUser(evt.userId, 'payment:update', {
          status: 'EXPIRED',
          orderId: evt.orderId,
          message: 'Phiên thanh toán đã hết hạn',
          at: evt.at,
        });
        break;
      default:
        this.logger.warn(`Unknown payment event: ${(evt as PaymentEvent).event}`);
    }
  }
}
