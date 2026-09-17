# Payment Service — Kiến trúc & Developer Guide

Tài liệu nội bộ cho lập trình viên: cấu trúc mã, luồng xử lý, data model, quy ước.
Các tài liệu liên quan:
- [README.md](../README.md) — chạy nhanh + API tóm tắt.
- [INTEGRATION.md](../INTEGRATION.md) — nối với Travel API (NodeJS).
- [DESIGN.md](../DESIGN.md) — quyết định thiết kế + roadmap.
- [api/openapi.yaml](../api/openapi.yaml) — đặc tả REST (phục vụ tại `GET /openapi.yaml`).

---

## 1. Service này chịu trách nhiệm gì

**Có**: tạo payment, state machine giao dịch, tích hợp gateway (PayOS/Stripe/Mock),
webhook/callback + verify, hoàn tiền (partial/full), lịch sử, idempotency,
đối soát (reconciliation), phát sự kiện.

**KHÔNG**: nghiệp vụ du lịch (đơn hàng, gói Premium, mở khoá tính năng). Những
thứ đó ở Travel API — service này chỉ báo "đã trả tiền" qua sự kiện.

Ranh giới: DB riêng (port 5433), auth service-to-service bằng `X-Internal-Key`.

---

## 2. Clean Architecture — bản đồ mã

Phụ thuộc luôn hướng **vào trong**: `presentation → application → domain`.
Domain không import gì của tầng ngoài.

```
cmd/server/main.go        Composition root: đọc config, wiring, router, cron, shutdown
│
├─ api/                   OpenAPI spec (embed) — phục vụ /openapi.yaml
│
├─ internal/
│  ├─ payment/
│  │  ├─ domain/          ⬅ TRUNG TÂM. Không phụ thuộc ai.
│  │  │   payment.go          Aggregate Payment + hành vi (MarkPaid/Refund/…)
│  │  │   payment_status.go   Enum + bảng chuyển trạng thái hợp lệ
│  │  │   payment_item.go     Value object
│  │  │
│  │  ├─ service/         Application layer (use-case). Điều phối domain + cổng.
│  │  │   payment_service.go  Create/ProcessWebhook/Refund/Reconcile/ExpireDue
│  │  │
│  │  ├─ repository/      Cổng bền vững (interface + PostgresRepository/pgx)
│  │  ├─ dto/             Type tầng presentation (request/response) + mapper
│  │  └─ handler/         HTTP handler (chi) cho REST nội bộ
│  │
│  ├─ gateway/            Cổng thanh toán (abstraction, provider không lộ ra ngoài)
│  │   gateway.go             Interface PaymentGateway + Factory + Status chuẩn hoá
│  │   mock/ payos/ stripe/   Adapter từng provider
│  │   breaker/               Circuit breaker bọc gateway mạng
│  │
│  ├─ webhook/            Handler nhận callback gateway (public, verify chữ ký)
│  ├─ event/              Contract sự kiện + Publisher RabbitMQ (+ Noop fallback)
│  ├─ idempotency/        Lock phân tán + dedupe (Redis, có fallback)
│  └─ metrics/            Prometheus collectors nghiệp vụ
│
├─ pkg/                   Tiện ích dùng chung (logger, response, middleware)
├─ migrations/           SQL golang-migrate
└─ configs/              Nạp config từ env
```

**Quy tắc phụ thuộc quan trọng**: `service` định nghĩa interface nó cần
(`repository.Repository`, `gateway.PaymentGateway`, `event.Publisher`); `main`
tiêm implementation cụ thể. Nhờ đó test service bằng fake, không cần infra
(xem `payment_service_test.go`).

---

## 3. Domain: aggregate & state machine

`Payment` là **aggregate root** — nguồn sự thật của 1 giao dịch. Mọi thay đổi
trạng thái đi qua method trên nó (không set `Status` trực tiếp từ ngoài), nên
mọi chuyển trạng thái đều được `transition()` kiểm tra tính hợp lệ.

```
                 ┌─────────► PAID ──► PARTIALLY_REFUNDED ──► REFUNDED
   (tạo)         │            │
  PENDING ───────┤            └──(cả hai forward-only, không quay lại)
        │        ├─────────► FAILED
        │        ├─────────► EXPIRED      (expiry cron)
        │        └─────────► CANCELLED
        └── terminal: FAILED/EXPIRED/CANCELLED/REFUNDED không đổi nữa
```

- `MarkPaid(amount, currency, at)` — **kiểm tra amount & currency khớp** rồi
  PENDING→PAID (chống webhook sai số tiền).
- `Refund(amount)` — cộng dồn `RefundedAmount`; bằng tổng → REFUNDED, nhỏ hơn →
  PARTIALLY_REFUNDED; vượt quá → lỗi.
- Bảng `allowedTransitions` trong `payment_status.go` là nơi DUY NHẤT khai báo
  chuyển trạng thái hợp lệ.

---

## 4. Các luồng chính

### 4.1 Tạo payment (`POST /api/v1/payments`)
```
Handler → dto.ToServiceInput → Service.Create
  1. Có Idempotency-Key & đã tồn tại? → trả payment cũ (replay), dừng.
  2. factory.Get(gateway) → gw.CreatePayment() (gọi provider, lấy checkoutUrl/QR)
  3. repo.Create() (payment + items trong 1 transaction)
  4. audit CREATE + metric created
→ trả PaymentResponse (ẩn field nội bộ)
```

### 4.2 Webhook (`POST /api/v1/webhooks/{gateway}` — public)
```
webhook.Handler.Receive → Service.ProcessWebhook
  1. gw.VerifyWebhook()      xác thực chữ ký, chuẩn hoá về WebhookResult
  2. repo.SaveWebhookEvent() dedupe theo (gateway, external_id) — trùng → dừng
  3. idem.Lock("pay:"+id)   khoá phân tán, tránh đua với reconcile
  4. MarkPaid | MarkFailed   (forward-only; sai số tiền → lỗi, gateway retry)
  5. repo.Update + audit + metric
  6. publish payment.paid | payment.failed
```
**Idempotency 2 lớp**: `Idempotency-Key` (bước tạo) + `gateway+external_id`
(bước webhook, có UNIQUE ở DB làm chốt chặn cuối). Redis chỉ để tối ưu; mất
Redis vẫn đúng nhờ ràng buộc DB.

### 4.3 Hoàn tiền (`POST /…/refund`)
`gw.RefundPayment` → `domain.Refund` → update → audit → `publish payment.refunded`.
`amount` = 0 nghĩa là hoàn phần còn lại.

### 4.4 Đối soát — reconciliation (cron 5 phút)
Với payment còn PENDING & đã "già" (`created_at < now-2m`) & có `gateway_txn_id`:
hỏi thẳng `gw.GetPayment()`; nếu provider báo PAID/FAILED thì áp dụng dưới lock.
Khôi phục các webhook bị lỡ/mất. Idempotent nhờ forward-only.

### 4.5 Hết hạn (cron 1 phút)
`repo.ExpirePending(now)` → `MarkExpired` cho PENDING quá `expires_at` (mặc định
TTL 15 phút) → `publish payment.expired`.

---

## 5. Data model (Postgres)

| Bảng | Vai trò | Điểm đáng chú ý |
|------|---------|-----------------|
| `payments` | Aggregate | `order_code` unique (gateway-friendly), `idempotency_key`, `status`, `refunded_amount` |
| `payment_items` | Item của đơn | FK `payment_id` |
| `webhook_events` | Dedupe webhook | **UNIQUE (gateway, external_id)** — chốt idempotency |
| `audit_log` | Vết mọi thay đổi | action + from/to status + actor |

Tiền lưu là **int64 đơn vị nhỏ nhất** + `currency` riêng (VND: đồng, USD: cent) —
không dùng float.

---

## 6. Sự kiện (RabbitMQ)

- Exchange `payment.events` (topic), routing `payment.paid|failed|refunded|expired`.
- DLX `payment.dlx` → queue `payment.dead` cho message hỏng.
- Payload **versioned** (`event.EventVersion`) — xem `event/events.go`.
- Publish **không bao giờ làm hỏng transaction**: bus chết → chỉ log (at-least-once
  được bù bằng reconciliation + consumer idempotent phía Node).

---

## 7. Độ bền & khả năng quan sát

| Cơ chế | Ở đâu | Ý nghĩa |
|--------|-------|---------|
| Circuit breaker | `gateway/breaker` | 5 lỗi liên tiếp → mở 30s (fail-fast) → half-open |
| Distributed lock | `idempotency` | Chống đua webhook ↔ reconcile trên cùng payment |
| Timeout | mỗi gateway `http.Client` 15s | Không treo request |
| Graceful shutdown | `main` | Đóng cron + HTTP trong 10s |
| Metrics | `/metrics` | `payment_*_total` (created/paid/failed/refunded/expired/reconciled/webhook) |
| Audit log | bảng `audit_log` | Truy vết pháp lý/đối soát |

---

## 8. Config (env)

Nạp bởi `configs/config.go` (godotenv). Các khoá chính:

| Env | Mặc định | Ghi chú |
|-----|----------|---------|
| `PORT` | 3100 | |
| `DATABASE_URL` | — | Postgres riêng của payment |
| `REDIS_URL` | — | Idempotency/lock; trống → bỏ lock, DB làm chốt |
| `RABBITMQ_URL` | — | Trống/không nối được → NoopPublisher |
| `INTERNAL_API_KEY` | — | Phải khớp `PAYMENT_INTERNAL_KEY` bên Node |
| `DEFAULT_GATEWAY` | MOCK | MOCK / PAYOS / STRIPE |
| `PUBLIC_BASE_URL` | — | Dựng return/cancel URL |
| `PAYOS_*`, `STRIPE_*`, `MOCK_WEBHOOK_KEY` | — | Gateway chỉ đăng ký khi đủ key |

---

## 9. Thêm một gateway mới

1. Tạo `internal/gateway/<name>/<name>.go`, implement interface `PaymentGateway`
   (Name, CreatePayment, GetPayment, CancelPayment, RefundPayment, VerifyWebhook).
2. `GetPayment` phải map status provider → `gateway.Status` chuẩn (cho reconcile).
3. `VerifyWebhook` trả `WebhookResult{ExternalID,...}` — `ExternalID` là khoá dedupe.
4. Đăng ký trong `main.go` (bọc `breaker.Wrap` nếu là gateway mạng); thêm case
   vào `webhook/handler.go` `mapGateway`.
Không sửa domain/service — đó là điểm mấu chốt của thiết kế.

---

## 10. Test

| Gói | Kiểu | Không cần infra? |
|-----|------|------------------|
| `domain` | thuần logic state machine/refund | ✅ |
| `service` | fake repo + fake gateway + fake publisher | ✅ |
| `gateway/breaker` | trip/recover, bypass webhook | ✅ |
| `gateway/stripe` | verify chữ ký (valid/bad/stale) | ✅ |

```bash
go test ./...      # tất cả chạy được không cần Postgres/Redis/RabbitMQ
```
Gateway cần credential thật (PayOS/Stripe live call) không verify được ở đây —
code theo đúng contract tài liệu của provider.
