# Payment Service (Go)

Payment microservice for AI Travel Planner. Owns payments only (create, state,
gateway integration, webhook, refund, history, idempotency, events).

**Docs:** [DESIGN.md](DESIGN.md) (thiết kế + roadmap) ·
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (kiến trúc mã, luồng, data model) ·
[INTEGRATION.md](INTEGRATION.md) (nối với Travel API) ·
[api/openapi.yaml](api/openapi.yaml) (REST spec).

## Run
```bash
cp .env.example .env
# with Docker (own Postgres + auto-migrate):
docker-compose up -d --build
# → service on :3100 ; healthz http://localhost:3100/healthz ; /metrics

# or locally:
go mod download
# apply migrations (needs golang-migrate):
migrate -path migrations -database "$DATABASE_URL" up
go run ./cmd/server
```
Default gateway is **MOCK** (no credentials needed). Set `PAYOS_*` / `STRIPE_*`
to enable real gateways.

## API (prefix `/api/v1`)
Internal endpoints require header `X-Internal-Key: <INTERNAL_API_KEY>`.

| Method | Path | Notes |
|--------|------|-------|
| POST | `/payments` | Create — body `{orderId,userId,gateway?,amount,currency,description?,items?[],metadata?}`, header `Idempotency-Key` |
| GET | `/payments/{paymentId}` | Get by id |
| GET | `/payments/order/{orderId}` | Get by order (NodeJS status check) |
| POST | `/payments/{paymentId}/refund` | Refund `{amount?}` (full if omitted) |
| GET | `/paymentHistory?userId=&status=` | History |
| POST | `/webhooks/{gateway}` | Gateway callback (payos/stripe/mock), signature-verified — **no** internal key |

## Try it (mock gateway)
```bash
# 1) create
curl -sX POST localhost:3100/api/v1/payments \
  -H 'X-Internal-Key: dev-internal-key-change-me' -H 'Idempotency-Key: abc' \
  -H 'Content-Type: application/json' \
  -d '{"orderId":"order-1","userId":"u1","amount":50000,"currency":"VND","description":"Premium plan"}'
# → returns paymentId + orderCode + checkoutUrl (mock)

# 2) simulate the gateway webhook (signed HMAC of the body with MOCK_WEBHOOK_KEY)
BODY='{"eventId":"evt-1","txnId":"mock-txn-<orderCode>","orderCode":<orderCode>,"amount":50000,"currency":"VND","status":"PAID"}'
SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac mock-secret | awk '{print $2}')
curl -sX POST localhost:3100/api/v1/webhooks/mock -H "X-Signature: $SIG" -d "$BODY"
# → payment becomes PAID and a payment.paid event is published to RabbitMQ
```

## Observability & resilience
- `GET /openapi.yaml` — đặc tả OpenAPI 3 (nhúng sẵn trong binary).
- `GET /metrics` — Prometheus: `payment_created_total`, `payment_paid_total`,
  `payment_failed_total`, `payment_refunded_total`, `payment_expired_total`,
  `payment_reconciled_total`, `payment_webhook_total{gateway,result}`.
- **Circuit breaker** bọc gateway mạng (payos/stripe): 5 lỗi liên tiếp → mở mạch
  30s (fail-fast), rồi half-open thử lại.
- **Reconciliation cron** (5 phút) hỏi gateway để đồng bộ PENDING bị kẹt.

## Events (RabbitMQ)
Exchange `payment.events` (topic), routing keys `payment.paid|failed|refunded|expired`,
DLX `payment.dlx` → queue `payment.dead`. The NodeJS Travel API consumes `payment.#`
to unlock entitlements / notify (wired separately).

## Status state machine
`PENDING → PAID | FAILED | EXPIRED | CANCELLED` · `PAID → PARTIALLY_REFUNDED → REFUNDED`
(forward-only; terminal states never change).
