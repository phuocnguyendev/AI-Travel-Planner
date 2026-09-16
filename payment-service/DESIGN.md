# Payment Service — Design Doc
> Go microservice owning all payment concerns for AI Travel Planner. Written before implementation; review-first.

## 0. Review of the provided spec

The spec is solid and production-minded (state machine, gateway abstraction, webhook, idempotency, refund, events, DLQ, reconciliation). Decisions/additions layered on top:

| # | Point | Decision |
|---|-------|----------|
| 1 | **Service-to-service auth** (NodeJS ↔ Payment) — not in spec | Add an **internal HMAC/API key** header (`X-Internal-Key`) on the private create/refund endpoints. Webhooks use gateway signatures. |
| 2 | **Money representation** | `amount int64` in the **smallest unit** + explicit `currency` (VND has no minor unit → integer VND; Stripe USD → cents). Never floats. |
| 3 | **Idempotency = 2 layers** | (a) **Create**: client `Idempotency-Key` header → same key returns the same payment. (b) **Webhook**: dedupe by gateway event/transaction id. Both in Redis + a unique DB constraint as the durable backstop. |
| 4 | **Refund** | Support **partial refunds** → add `refundedAmount` + status `PARTIALLY_REFUNDED`; full refund → `REFUNDED`. (Spec had only REFUNDED.) |
| 5 | **Expiry** | A scheduler marks `PENDING → EXPIRED` after `expiresAt`. |
| 6 | **Reconciliation (đối soát)** | Scheduled job compares gateway records vs DB, flags mismatches to an `audit_log` + alert metric. |
| 7 | **Webhook safety** | verify signature → find payment → idempotency check → **amount+currency match** → **forward-only** transition (never downgrade a `PAID`) → publish event. |
| 8 | **Own database** | Payment Service owns its **own Postgres DB** (`payment_db`) — microservice boundary; never reads Travel Planner tables. |
| 9 | **Gateways** | Interface + **mock** (local dev, clearly labelled) + **payos** + **stripe** adapters (real code, gated on keys — can't be run without credentials). |
| 10 | **Event contract** | Versioned event payloads on RabbitMQ; DLQ for un-consumable/failed events. |

Everything else in the spec is adopted as-is.

## 1. Responsibilities (and non-responsibilities)
Owns: create payment, transaction state, gateway integration, webhook/callback, verification, refund, history, idempotency, reconciliation, event emission.
Does **not** own: what a "package/plan" is, entitlement/feature-gating, user accounts — those stay in the NodeJS Travel API. Payment links back only via `orderId`.

## 2. Architecture
```
NodeJS Travel API ──REST(+X-Internal-Key)──► Payment Service (Go)
Payment Gateway  ──webhook(signed)─────────► Payment Service
                                               │
                 ┌─────────────────────────────┼───────────────────────┐
                 ▼                             ▼                         ▼
             PostgreSQL (payment_db)        Redis                    RabbitMQ
             source of truth            idempotency/lock/cache     payment.events
                                                                       │
                                        NodeJS ◄── Notification ◄──────┘ (+ DLQ)
```
Layers (Clean-ish): `domain` (entities + state machine, no deps) → `service` (use cases) → `repository` (pgx) / `gateway` / `event` / `idempotency` (infra) → `handler` (HTTP).

## 3. Domain

### PaymentStatus (state machine)
```
PENDING ─► PAID ─► PARTIALLY_REFUNDED ─► REFUNDED
   │                    │
   ├─► FAILED           └─► REFUNDED
   ├─► EXPIRED
   └─► CANCELLED
```
Transitions are validated in one place (`domain.CanTransition`). Forward-only; a terminal state (FAILED/EXPIRED/CANCELLED/REFUNDED) never changes.

### Payment (UUID id)
`id, orderId, userId, gateway, gatewayTxnId?, orderCode(int64 unique), amount, currency, status, description, items[], metadata, idempotencyKey?, refundedAmount, checkoutUrl?, qrCode?, expiresAt, paidAt?, createdAt, updatedAt`.

### PaymentItem
`id, paymentId, name, quantity, unitPrice, amount`.

### AuditLog / WebhookEvent
`webhook_event(id, gateway, externalId unique, payload, receivedAt, processed)` for idempotency; `audit_log(id, paymentId, action, fromStatus, toStatus, actor, detail, createdAt)`.

## 4. API (REST)

Public (called by NodeJS, `X-Internal-Key` required):
| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/v1/payments` | Create payment (Idempotency-Key header) → `{ paymentId, checkoutUrl, qrCode, orderCode, status }` |
| GET | `/api/v1/payments/{paymentId}` | Get by id |
| GET | `/api/v1/payments/order/{orderId}` | Get by order (NodeJS status check) |
| POST | `/api/v1/payments/{paymentId}/refund` | Refund `{ amount? }` (full if omitted) |
| GET | `/api/v1/paymentHistory?userId=&status=&page=` | History |

Webhooks (gateway → us, signature-verified, no internal key):
| POST | `/api/v1/webhooks/payos` |
| POST | `/api/v1/webhooks/stripe` |

Ops: `GET /healthz`, `GET /metrics` (Prometheus).

## 5. Create-payment flow
```
validate → idempotency check (return existing if key seen) → generate orderCode →
persist Payment(PENDING) + items (one tx) → gateway.CreatePayment → save checkoutUrl/qr/txnId →
return. (Gateway failure → mark FAILED, surface error.)
```

## 6. Webhook flow
```
verify signature → parse → dedupe (webhook_event.externalId) → load payment →
validate amount+currency → CanTransition(PENDING→PAID) → update (paidAt) in tx →
write audit_log → publish payment.paid → ack. Any step fails → nack→retry→DLQ.
```

## 7. Idempotency
- **Create**: unique DB index on `(idempotencyKey)`; Redis `SETNX idem:create:<key>` short-circuit; on repeat return the stored payment.
- **Webhook**: unique DB index on `webhook_event.externalId`; Redis dedupe; processing under a Redis **distributed lock** per `paymentId`.

## 8. Events (RabbitMQ, exchange `payment.events`, topic)
Routing keys: `payment.paid`, `payment.failed`, `payment.refunded`, `payment.expired`.
Payload (versioned): `{ version, event, paymentId, orderId, userId, amount, currency, gateway, at }`.
Publisher confirms + a `payment.dlx` dead-letter. NodeJS binds `payment.#` to react (unlock entitlement, notify).

## 9. Gateway abstraction
```go
type PaymentGateway interface {
  CreatePayment(ctx, CreatePaymentRequest) (*CreatePaymentResponse, error)
  GetPayment(ctx, txnID string) (*PaymentResponse, error)
  CancelPayment(ctx, txnID string) error
  RefundPayment(ctx, txnID string, amount int64) error
  VerifyWebhook(ctx, WebhookRequest) (*WebhookResult, error)
}
```
`gateway.Factory.Get("PAYOS"|"STRIPE"|"MOCK")`. **mock** for local/tests (returns a fake checkout URL, deterministic — dev only, never in prod config). payos/stripe are real adapters gated on keys; missing keys → that gateway is unavailable (not faked).

## 10. Cross-cutting (production)
Transactional DB writes · Redis distributed lock · timeouts on every gateway/DB call · retry (transient) + circuit breaker around gateways · webhook & event retry → DLQ · structured logging (slog, request id) · audit log · Prometheus metrics + OpenTelemetry traces · reconciliation & expiry cron.

## 11. Tech stack
Go · chi (HTTP) · **pgx** (Postgres) · golang-migrate · **redis/go-redis** (idempotency/lock/cache) · **amqp091** (RabbitMQ events + DLQ) · go-playground/validator · **slog** (logging) · OpenAPI · Docker · Prometheus/Grafana · OpenTelemetry.

## 12. Folder structure
```
payment-service/
├── cmd/server/main.go
├── internal/
│   ├── payment/{domain,service,repository,handler}/
│   ├── gateway/{gateway.go,mock,payos,stripe}/
│   ├── webhook/{handler.go,service.go}
│   ├── refund/service.go
│   ├── idempotency/service.go
│   └── event/{publisher.go,events.go}
├── migrations/            # golang-migrate SQL
├── pkg/{logger,response,middleware}/
├── configs/               # config load (env)
├── Dockerfile · docker-compose.yml · go.mod · README.md
```

## 13. Implementation roadmap (build order)
1. ✅ **Skeleton**: go.mod, config, logger, response, chi server, `/healthz`, `/metrics`, Dockerfile.
2. ✅ **Domain**: Payment/Item/Status + state machine + unit tests.
3. ✅ **DB**: migrations + pgx repository (payment, items, webhook_event, audit_log).
4. ✅ **Gateway**: interface + factory + **mock** adapter (+ payos/stripe stubs).
5. ✅ **Create + Get + Order + History** endpoints (service + handler + idempotency) + **DTO layer** (`internal/payment/dto`).
6. ✅ **Webhook** (signature verify) + event publish (versioned).
7. ✅ **Refund** (partial/full).
8. ✅ **Idempotency (Redis) + distributed lock**; **events + DLQ**.
9. ✅ **Reconciliation + expiry cron** (đối soát: hỏi gateway đồng bộ PENDING kẹt) + service unit tests.
10. ✅ **Real payos + stripe** verify/GetPayment (gated on keys); **circuit breaker** quanh gateway mạng; **OpenAPI** (`/openapi.yaml`); Prometheus metrics nghiệp vụ (`internal/metrics`). Tests: breaker + stripe signature.

Each step: build + unit test where deterministic. Gateways needing real credentials can't be runtime-verified here — code follows each provider's documented contract.

## 14. Integration with the existing app (additive, no breaking change)
- New service, own DB — the NestJS app is untouched.
- ✅ NestJS: `PaymentClient` (REST) tạo/tra cứu/hoàn tiền + `PaymentEventConsumer` bind `payment.#` trên `payment.events`, đẩy realtime `payment:update` cho user. Chi tiết: [INTEGRATION.md](INTEGRATION.md).
