# Phase 3 — Real-time (SSE + WebSocket)

Hai tính năng real-time, và đây là nơi **Redis + RabbitMQ kết hợp**:
1. **SSE streaming chat** — trả lời AI từng chữ như ChatGPT.
2. **WebSocket notifications** — đẩy thông báo tức thì, scale ngang bằng **Redis adapter**; khép kín vòng **worker → RabbitMQ → API → WebSocket**.

## 1. SSE Streaming Chat

```
POST /ai/chat/stream  (Authorization: Bearer)
   → GeminiService.chatStream()  (sendMessageStream, async generator)
   → res.write("data: {\"delta\":\"...\"}\n\n")   text/event-stream
```

- API: `apps/api/src/presentation/controllers/ai.controller.ts` → `chatStream` ghi từng chunk theo chuẩn SSE.
- Web: `apps/web/src/app/chat/page.tsx` dùng `fetch` (giữ header Authorization) + đọc `ReadableStream`, tách event theo `\n\n`, nối `delta` vào bong bóng chat đang chạy.
- Vì sao `fetch` chứ không `EventSource`: `EventSource` không gắn được header `Authorization`.

## 2. WebSocket Notifications

```
                       ┌──────────────── Redis (pub/sub adapter) ───────────────┐
Browser ──socket.io──►  API RealtimeGateway  (namespace /realtime)              │
   ▲                     - handshake auth: JWT access token                     │
   │                     - join room user:<id>                                  │
   │  emit 'notification' (user)  |  emit 'system:update' (broadcast)           │
   └───────────────────────────────────────────────────────────────────────────┘
```

- **Gateway**: `apps/api/src/infrastructure/realtime/realtime.gateway.ts`. Client kết nối kèm JWT (`auth.token`); xác thực → join `user:<id>`; socket không hợp lệ bị `disconnect`.
- **Redis adapter**: `redis-io.adapter.ts` + `main.ts`. Nhờ Redis pub/sub, `emit` fan-out qua **mọi instance API** (scale ngang). Không có Redis → tự fallback in-memory (1 instance).
- **User-scoped**: `SendNotificationUseCase` sau khi lưu DB → `gateway.emitToUser(userId, 'notification', notif)` → mọi tab/thiết bị của user nhận ngay.

### Vòng khép kín worker → API
```
worker crawl xong ─publish notify.crawl_done─► RabbitMQ travel.events
                                                     │ (bind notify.#)
                                        API travel.notify queue
                                                     │ NotificationConsumer
                                        gateway.broadcast('system:update')
                                                     ▼
                                        tất cả client thấy toast "dữ liệu vừa cập nhật"
```
- Worker: `queue/publisher.go` `PublishNotify` (routing `notify.crawl_done`).
- API: `notification.consumer.ts` bind `notify.#`, broadcast qua WebSocket.

## 3. Frontend
- `hooks/useRealtime.ts` — kết nối `/realtime`, gom sự kiện `notification` + `system:update`, đếm unread.
- `components/NotificationBell.tsx` — chuông có chấm "live", badge unread, dropdown danh sách. Gắn trên navbar khi đã đăng nhập.

## 4. Chạy thử

```bash
docker-compose up -d postgres redis rabbitmq
cd apps/api && yarn start:dev
cd apps/web && yarn dev            # đăng nhập trước
```

- **Chat stream**: mở `/chat`, gõ câu hỏi → chữ hiện dần.
- **Notification real-time**: đăng nhập, rồi gọi
  ```bash
  curl -X POST http://localhost:3001/api/v1/notifications/test \
    -H "Authorization: Bearer <token>" -H "Content-Type: application/json" -d '{}'
  ```
  → chuông 🔔 nhảy số ngay lập tức (không cần refresh).
- **Vòng worker**: chạy worker + `curl .../destinations/seed` → worker crawl xong → toast "system:update" tới mọi client.

## 5. Env
```
REDIS_URL=redis://localhost:6379      # api (WebSocket backplane)
RABBITMQ_URL=amqp://guest:guest@localhost:5672/
```

## 6. Hướng mở rộng
- Presence (đang online), typing indicator cho chat.
- Cộng tác chỉnh lịch trình nhiều người (rooms theo tripId, OT/CRDT).
- Lưu SSE chat vào DB để có lịch sử hội thoại.
