# Phase 2 — RabbitMQ Event Pipeline

Thay Redis list-queue của worker bằng RabbitMQ chuẩn: topic exchange, routing key, ack/nack thủ công, **dead-letter exchange**, retry có giới hạn, prefetch. Redis **vẫn giữ** trong stack cho cache + real-time backplane (Phase 3+).

## 1. Vì sao RabbitMQ thay vì Redis list

| | Redis list (cũ) | RabbitMQ (mới) |
|---|---|---|
| Định tuyến | 1 key = 1 hàng đợi | exchange + routing key → nhiều queue |
| Ack | pop là mất | ack/nack thủ công, `requeue` |
| Thất bại | tự code retry | **dead-letter exchange** + retry header |
| Cân tải | không | `prefetch` (fair dispatch) |
| Quan sát | phải tự soi | Management UI (:15672) |

## 2. Topology

```
                    ┌─────────────── travel.events (topic) ───────────────┐
 API / cron ──publish──►  routing: crawl.destination ─► [travel.crawl]     │
                          routing: embed.generate    ─► [travel.embed]     │
                    └──────────────────────────────────────────────────────┘
                                   │ (nack requeue=false / hết retry)
                                   ▼
                        travel.dlx (fanout) ─► [travel.dead]
```

- **Exchange** `travel.events` (topic, durable).
- **Queues** `travel.crawl` (bind `crawl.#`), `travel.embed` (bind `embed.#`), mỗi queue khai báo `x-dead-letter-exchange: travel.dlx`.
- **DLX** `travel.dlx` (fanout) → `travel.dead` giữ message hỏng/hết retry để soi.

Định nghĩa tại `apps/worker/queue/publisher.go` (`declareTopology`). API chỉ `assertExchange` phần exchange rồi publish (worker sở hữu queue).

## 3. Retry & Dead-letter (worker consumer)

`apps/worker/queue/consumer.go`:
- `Qos(prefetch=10)` — không nhận quá 10 message chưa ack cùng lúc.
- Xử lý thành công → `Ack`.
- Handler lỗi:
  - đọc header `x-attempt`; nếu `< maxAttempts (3)` → **republish** cùng routing key với `x-attempt++` (backoff `attempt × 1s`, bỏ qua nếu đang shutdown) rồi `Ack` bản gốc.
  - nếu `>= maxAttempts` → `Nack(requeue=false)` → message rơi vào **DLX → travel.dead**.
- Body/handler không hợp lệ → `Nack(requeue=false)` (dead-letter luôn).
- Shutdown: `ctx` cancel dừng vòng consume, `Wait()` đợi các loop thoát trước khi `Close()` — không mất message đang xử lý.

## 4. Luồng end-to-end (API ↔ Worker)

```
POST /destinations  hoặc  GET /destinations/seed
        │  (NestJS RabbitMQService.publishCrawl)
        ▼
 travel.events  routing "crawl.destination"
        ▼
 travel.crawl  ─► worker crawler.CrawlDestination → upsert places vào Postgres
```

- API: `apps/api/src/infrastructure/external/messaging/rabbitmq.service.ts` — publish `crawl_destination` khi tạo/seed destination. **Degrade gracefully**: broker chết thì publish thành no-op (log), request API vẫn thành công.
- Worker: nhận, crawl, ghi DB. Cron `DailyCrawl` cũng publish `crawl.*` cho toàn bộ destination.

## 5. Chạy thử

```bash
docker-compose up -d postgres redis rabbitmq   # Redis vẫn chạy song song
# Management UI: http://localhost:15672  (guest / guest)

# Worker
cd apps/worker && cp .env.example .env && go run .

# API (terminal khác)
cd apps/api && yarn start:dev

# Kích hoạt pipeline: seed → API publish crawl.* → worker crawl
curl http://localhost:3001/api/v1/destinations/seed
```

Vào Management UI → tab **Queues** thấy `travel.crawl`, `travel.embed`, `travel.dead`; tab **Exchanges** thấy `travel.events`, `travel.dlx`. Quan sát message chạy qua khi seed.

## 6. Env
```
# worker & api
RABBITMQ_URL=amqp://guest:guest@localhost:5672/
```

## 7. Hướng mở rộng
- Publisher confirms + mandatory routing để chắc chắn message được nhận.
- Delayed-retry đúng nghĩa bằng plugin `rabbitmq_delayed_message_exchange` (thay vì sleep in-process).
- Tách consumer notification (`notify.*`) đẩy FCM/WebSocket ở Phase 3.
