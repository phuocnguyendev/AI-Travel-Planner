# Phase 7 — Weather Worker + Trip Assistant

Hai tính năng: **Trip Assistant** (chat đọc itinerary hiện tại → đề xuất sửa, không tạo plan mới) và **Real-time Weather Adjustment** (mưa → dời hoạt động ngoài trời). Dùng lại realtime của Phase 3. Thời tiết lấy từ **Open-Meteo (free, no key)**.

## 1. Weather Worker (Go)

`apps/worker/weather/weather.go` + `jobs.WeatherCheck`:
- Cron mỗi 3h (và chạy lúc khởi động): với mỗi điểm đến (toạ độ = trung bình toạ độ các place), gọi Open-Meteo lấy `precipitation_probability` 12h tới.
- Nếu khả năng mưa ≥ 60% → `PublishNotify("weather_alert", {slug, rainProb, message})`.
- API `NotificationConsumer` (bind `notify.#`) → `gateway.broadcast('system:update', {message})` → **chuông 🔔 realtime** trên web.

→ Vòng: **Weather Worker → RabbitMQ → API → WebSocket** (đúng sơ đồ đề xuất).

## 2. Trip Assistant (đọc itinerary → đề xuất sửa)

`POST /ai/assistant` — body `{ days, message, context? }`:
- Gemini nhận **lịch trình hiện tại** + yêu cầu, trả `{ reply, suggestedDays|null, hasChanges }`.
- Khác `generate-itinerary`: **sửa cái đang có** thay vì tạo mới.

Ví dụ yêu cầu: *"Ngày mai đi 3 chỗ gần nhau, ăn tối chỗ local"* → assistant đề xuất đổi và trả `suggestedDays` để bấm **Áp dụng**.

## 3. Weather Adjust (on-demand)

`POST /ai/itinerary/weather-adjust` — body `{ days, lat, lng, date?, place? }`:
- `WeatherService` (Open-Meteo) lấy giờ mưa; nếu không mưa đáng kể → giữ nguyên.
- Có mưa → Gemini chuyển hoạt động **ngoài trời** ra khỏi giờ mưa, đưa **trong nhà** (bảo tàng/cafe/mua sắm) vào giờ mưa. Trả `{ adjusted, days, notes, forecast }`.

## Frontend
Trang `trips/[id]/plan` (khu vực kết quả):
- Card **🤖 Trợ lý chuyến đi**: ô chat → `reply` + nút **Áp dụng thay đổi** (nếu có `suggestedDays`).
- Nút **🌦️ Điều chỉnh theo thời tiết** (khi map được điểm đến → toạ độ) → gọi weather-adjust, cập nhật `days` + hiện notes.
- Hook: `useTripAssistant`, `useWeatherAdjust` trong `hooks/useItinerary.ts`.

## Chạy thử
```bash
docker-compose up -d postgres redis rabbitmq
cd apps/worker && go run .     # WeatherCheck chạy sau ~10s, log alert nếu mưa
cd apps/api && yarn start:dev
# on-demand:
curl -X POST .../ai/itinerary/weather-adjust -H 'Content-Type: application/json' \
  -d '{"days":[...],"lat":16.05,"lng":108.22,"place":"Đà Nẵng"}'
```

## Mở rộng
- Assistant thành tool-calling agent (Phase 8).
- Weather alert theo trip cụ thể của user (emitToUser) thay vì broadcast.
- Cache forecast trong Redis (TTL ~1h) để giảm gọi Open-Meteo.
