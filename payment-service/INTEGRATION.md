# Kết nối Payment Service (Go) với Travel API (NodeJS)

Tài liệu này hướng dẫn chạy Payment Service và ghép nối với `apps/api` (NestJS).
Có **2 kênh giao tiếp**, tách bạch theo hướng:

```
                 (1) HTTP đồng bộ  X-Internal-Key
  NodeJS  ───────────────────────────────────────►  Payment Service
 (apps/api)   POST /payments, /refund, GET status         (Go, :3100)
     ▲                                                        │
     │        (2) RabbitMQ bất đồng bộ  payment.#            │
     └──────────────  payment.events (topic)  ◄──────────────┘
        PaymentEventConsumer  ← payment.paid/failed/refunded/expired
```

- **(1) HTTP** — Node chủ động gọi sang để *tạo* payment, *hoàn tiền*, *tra cứu*.
  Xác thực bằng header `X-Internal-Key` (shared secret, không đi qua Internet công khai).
- **(2) RabbitMQ** — Payment *phát* sự kiện khi trạng thái đổi (thường do webhook
  từ gateway), Node *nghe* để mở khoá đơn / đẩy realtime cho user. Bất đồng bộ,
  không block, có DLQ.

> Gateway (PayOS/Stripe) gọi **thẳng** webhook vào Payment Service, **không** qua Node.

---

## 1. Thứ tự khởi động

Cần Postgres (riêng của payment), Redis và RabbitMQ (dùng chung với Travel stack).

```bash
# a) Hạ tầng dùng chung của Travel (Redis + RabbitMQ) — nếu chưa chạy
cd apps/... && docker-compose up -d rabbitmq redis   # hoặc stack sẵn có của bạn

# b) Payment Service (kèm Postgres riêng :5433 + tự migrate)
cd payment-service
cp .env.example .env          # sửa INTERNAL_API_KEY cho khác mặc định
docker-compose up -d --build
curl localhost:3100/healthz   # → {"success":true,...}

# c) Travel API
cd apps/api
cp .env.example .env          # điền PAYMENT_SERVICE_URL + PAYMENT_INTERNAL_KEY
yarn start:dev
```

**Khớp secret** — bắt buộc 2 giá trị này bằng nhau:

| payment-service/.env | apps/api/.env |
|----------------------|---------------|
| `INTERNAL_API_KEY`   | `PAYMENT_INTERNAL_KEY` |

Và cả hai trỏ về **cùng** `RABBITMQ_URL` thì consumer mới nhận được event.

---

## 2. Phía Node có gì

Tất cả nằm trong `apps/api/src/infrastructure/external/payment/`:

| File | Vai trò |
|------|---------|
| `payment.types.ts` | Types tập trung (khớp dto + event của Go) |
| `payment.client.ts` | `PaymentClient` — HTTP client (create/getByOrder/refund/history) |
| `payment-event.consumer.ts` | `PaymentEventConsumer` — nghe `payment.#`, đẩy realtime cho user |

Cổng HTTP cho frontend: `apps/api/src/presentation/controllers/payments.controller.ts`
(route `/payments`, có JWT — tự gắn `userId` từ token).

### Gọi từ code (inject `PaymentClient`)
```ts
constructor(private payment: PaymentClient) {}

const p = await this.payment.create({
  orderId, userId, amount: 50000, currency: 'VND',
  description: 'Nâng cấp Premium',
});
// → redirect người dùng tới p.checkoutUrl (hoặc render p.qrCode)
```

### Nhận kết quả (không polling)
Khi user thanh toán xong, gateway bắn webhook → Payment cập nhật PAID → phát
`payment.paid`. `PaymentEventConsumer` nhận và gọi
`realtime.emitToUser(userId, 'payment:update', {...})`. Frontend chỉ cần lắng
nghe socket event `payment:update`.

Chỗ mở khoá nghiệp vụ (cộng gói Premium, kích hoạt đơn...) đặt tại `TODO` trong
`dispatch()` của consumer.

---

## 3. Test end-to-end (gateway MOCK, không cần tiền thật)

```bash
# 1) Node tạo payment (hoặc gọi PaymentClient trong code)
curl -sX POST localhost:3100/api/v1/payments \
  -H 'X-Internal-Key: dev-internal-key-change-me' \
  -H 'Idempotency-Key: demo-1' -H 'Content-Type: application/json' \
  -d '{"orderId":"order-1","userId":"u1","amount":50000,"currency":"VND"}' | jq
# → lấy orderCode trong kết quả

# 2) Giả lập webhook "đã thanh toán" từ gateway (ký HMAC bằng MOCK_WEBHOOK_KEY)
ORDER_CODE=<orderCode ở bước 1>
BODY="{\"eventId\":\"evt-1\",\"txnId\":\"mock-$ORDER_CODE\",\"orderCode\":$ORDER_CODE,\"amount\":50000,\"currency\":\"VND\",\"status\":\"PAID\"}"
SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac mock-secret | awk '{print $2}')
curl -sX POST localhost:3100/api/v1/webhooks/mock -H "X-Signature: $SIG" -d "$BODY"

# 3) Payment phát payment.paid → log của apps/api hiện:
#    "payment event payment.paid order=order-1 user=u1"
#    và socket 'payment:update' bắn tới user u1.
```

Kiểm tra trạng thái bất kỳ lúc nào: `GET /api/v1/payments/order/order-1`
(qua Node: `GET /payments/order/order-1` kèm Bearer token).

---

## 4. Độ bền (reliability)

- **Idempotency 2 lớp**: `Idempotency-Key` lúc tạo + `gateway+external_id` lúc
  webhook → gateway retry hay Node gọi lại đều không tạo trùng / cộng tiền 2 lần.
- **Consumer manual-ack**: xử lý lỗi → `nack` không requeue → message rơi về
  `payment.dlx` → queue `payment.dead` (không loop vô hạn). Chỉ `ack` khi xong.
- **Suy biến an toàn**: RabbitMQ chết → consumer tự tắt, `PaymentClient` (HTTP)
  vẫn hoạt động; Payment không publish được thì chỉ log, không hỏng giao dịch.
- **Prefetch 10**: consumer không ôm quá nhiều message một lúc.

---

## 5. Đổi gateway thật (PayOS/Stripe)

Trong `payment-service/.env`, điền key tương ứng rồi đặt `DEFAULT_GATEWAY`:

```env
DEFAULT_GATEWAY=PAYOS
PAYOS_CLIENT_ID=...
PAYOS_API_KEY=...
PAYOS_CHECKSUM_KEY=...
```

Khai báo webhook URL trên dashboard của gateway trỏ về
`https://<payment-domain>/api/v1/webhooks/payos` (hoặc `/stripe`). Node **không**
cần đổi gì — vẫn gọi `PaymentClient.create({ gateway: 'PAYOS' })` hoặc để trống
để dùng default.
