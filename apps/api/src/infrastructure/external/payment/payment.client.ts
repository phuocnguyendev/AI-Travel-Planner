import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import type {
  CreatePaymentInput,
  PaymentResponse,
  PaymentStatus,
} from './payment.types';

/**
 * PaymentClient — HTTP client gọi sang Payment Service (Go).
 * Đây là ranh giới service-to-service: xác thực bằng header X-Internal-Key,
 * không gọi thẳng DB của payment. Mọi lỗi mạng/gateway được bọc lại rõ ràng.
 */
@Injectable()
export class PaymentClient {
  private readonly logger = new Logger(PaymentClient.name);
  private readonly baseUrl: string;
  private readonly internalKey: string;

  constructor(private readonly config: ConfigService) {
    this.baseUrl = (
      this.config.get<string>('PAYMENT_SERVICE_URL') || 'http://localhost:3100'
    ).replace(/\/$/, '');
    this.internalKey = this.config.get<string>('PAYMENT_INTERNAL_KEY') || '';
  }

  /** Tạo payment mới, trả về checkoutUrl/qrCode để redirect người dùng. */
  async create(input: CreatePaymentInput): Promise<PaymentResponse> {
    const idempotencyKey = input.idempotencyKey || randomUUID();
    return this.request<PaymentResponse>('POST', '/api/v1/payments', input, {
      'Idempotency-Key': idempotencyKey,
    });
  }

  /** Lấy payment theo id. */
  getById(paymentId: string): Promise<PaymentResponse> {
    return this.request<PaymentResponse>('GET', `/api/v1/payments/${paymentId}`);
  }

  /** Lấy payment theo orderId (dùng khi kiểm tra trạng thái đơn). */
  getByOrder(orderId: string): Promise<PaymentResponse> {
    return this.request<PaymentResponse>('GET', `/api/v1/payments/order/${orderId}`);
  }

  /** Hoàn tiền (amount rỗng = hoàn toàn bộ phần còn lại). */
  refund(paymentId: string, amount?: number): Promise<PaymentResponse> {
    return this.request<PaymentResponse>(
      'POST',
      `/api/v1/payments/${paymentId}/refund`,
      { amount: amount ?? 0 },
    );
  }

  /** Lịch sử giao dịch của user (lọc theo status tuỳ chọn). */
  history(userId: string, status?: PaymentStatus): Promise<PaymentResponse[]> {
    const q = new URLSearchParams({ userId });
    if (status) q.set('status', status);
    return this.request<PaymentResponse[]>('GET', `/api/v1/paymentHistory?${q}`);
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    extraHeaders: Record<string, string> = {},
  ): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const headers: Record<string, string> = {
      'X-Internal-Key': this.internalKey,
      ...extraHeaders,
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    let res: Response;
    try {
      res = await fetch(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (e) {
      this.logger.error(`Payment service unreachable: ${method} ${path} — ${(e as Error).message}`);
      throw new Error('PAYMENT_SERVICE_UNAVAILABLE');
    }

    const text = await res.text();
    const parsed = text ? JSON.parse(text) : {};
    if (!res.ok) {
      const msg = parsed?.error || parsed?.message || res.statusText;
      this.logger.warn(`Payment service ${res.status} on ${method} ${path}: ${msg}`);
      throw new Error(`PAYMENT_ERROR_${res.status}: ${msg}`);
    }
    // response envelope: { data: ... } hoặc trả thẳng object
    return (parsed?.data ?? parsed) as T;
  }
}
