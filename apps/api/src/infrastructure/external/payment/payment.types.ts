/**
 * Types tập trung cho tích hợp Payment Service (Go).
 * Khớp với `internal/payment/dto` và `internal/event/events.go` phía Go.
 * Mọi nơi trong API import từ đây thay vì tự khai báo lại inline.
 */

export type PaymentStatus =
  | 'PENDING'
  | 'PAID'
  | 'FAILED'
  | 'EXPIRED'
  | 'CANCELLED'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED';

export type PaymentGateway = 'MOCK' | 'PAYOS' | 'STRIPE';

export interface PaymentItemInput {
  name: string;
  quantity: number;
  unitPrice: number;
}

export interface CreatePaymentInput {
  orderId: string;
  userId: string;
  amount: number; // đơn vị nhỏ nhất (VND: đồng, USD: cent)
  currency: string;
  gateway?: PaymentGateway; // rỗng → default gateway của service
  description?: string;
  items?: PaymentItemInput[];
  metadata?: Record<string, unknown>;
  /** Khoá idempotency; nếu bỏ trống client sẽ tự sinh (UUID). */
  idempotencyKey?: string;
}

export interface PaymentItemResponse {
  name: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface PaymentResponse {
  id: string;
  orderId: string;
  userId: string;
  gateway: string;
  orderCode: number;
  amount: number;
  currency: string;
  status: PaymentStatus;
  description?: string;
  refundedAmount: number;
  checkoutUrl?: string;
  qrCode?: string;
  items?: PaymentItemResponse[];
  expiresAt?: string;
  paidAt?: string;
  createdAt: string;
  updatedAt: string;
}

/** Payload sự kiện phát trên exchange `payment.events` (routing `payment.#`). */
export interface PaymentEvent {
  version: number;
  event: 'payment.paid' | 'payment.failed' | 'payment.refunded' | 'payment.expired';
  paymentId: string;
  orderId: string;
  userId: string;
  amount: number;
  currency: string;
  gateway: string;
  at: string;
}

// ---- Hằng số topology RabbitMQ (phải khớp payment-service/internal/event) ----
export const PAYMENT_EXCHANGE = 'payment.events';
export const PAYMENT_ROUTING_ALL = 'payment.#';
