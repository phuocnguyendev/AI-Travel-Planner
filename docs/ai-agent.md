# Phase 8 — AI Travel Agent + Hotel Recommendation

Biến AI từ "generate itinerary" thành một **agent tự gọi công cụ** (Gemini function-calling) để lên kế hoạch trọn gói, cộng **gợi ý khách sạn theo độ tương thích lịch trình**.

## 1. AI Travel Agent (tool-calling)

`POST /ai/agent` — body `{ goal }`. Gemini chạy vòng lặp: gọi tool → nhận kết quả → gọi tiếp → tổng hợp câu trả lời cuối.

```
User goal
   ↓
Gemini (function calling loop, tối đa 6 bước)
   ├── search_destinations(query, region?)      → Elasticsearch
   ├── get_weather(lat, lng)                     → Open-Meteo
   ├── optimize_route(slug, mode)                → RouteOptimizer
   ├── plan_budget(total, days)                  → PlanBudget
   ├── recommend_hotel(slug)                     → HotelService
   └── generate_itinerary(destination, days)     → Gemini
   ↓
Kế hoạch cuối + trace các bước
```

- `GeminiService.runAgent(goal, declarations, handlers, maxSteps)` — vòng lặp: `functionCalls()` → chạy handler → `functionResponse` gửi lại.
- `RunAgentUseCase` khai báo 6 tool (schema `SchemaType`) và nối handler tới các use-case/service đã có ở Phase 1–7.
- Response: `{ answer, trace:[{step, tool, args, ok}] }` — trace giúp thấy agent đã "suy nghĩ" qua công cụ nào.

## 2. Hotel Recommendation (compatibility score)

`GET /recommendations/hotels/:slug`. `HotelService`:
- Lấy `Place` type `hotel` (toạ độ thật) + các điểm tham quan (POI) của điểm đến.
- Với mỗi khách sạn: khoảng cách haversine trung bình tới POI, số POI "gần" (≤3 km).
- **compatibilityScore** = rating×10 − avgDist×4 + nearCount×3; kèm giải thích *"gần N/M địa điểm, tiết kiệm ~X phút di chuyển"*.
- Seed đã thêm vài khách sạn có toạ độ cho da-lat / hoi-an / da-nang / phu-quoc.

> Về **hotelapi.co (makcorps free)**: cần JWT token và không trả toạ độ → không hợp cho chấm điểm theo khoảng cách. Đã chọn dùng `Place` type=hotel trong DB. Có thể cắm makcorps sau như nguồn giá phòng bổ sung (endpoint `GET /free/{city}`, header `Authorization: JWT <token>`).

## Frontend
- Trang `/agent`: ô mục tiêu + ví dụ → chạy agent → hiển thị **trace các bước** (tool + ✓/✗) và **kế hoạch cuối**. Hook `useAgent`.
- Trang `destinations/[slug]`: card **🏨 Khách sạn gợi ý** với điểm tương thích + giải thích. Hook `useHotelRecommendations`.
- Nav link **🧠 AI Agent**.

## Chạy thử
```bash
cd apps/api && yarn start:dev   # cần GOOGLE_API_KEY để agent gọi Gemini
# seed lại để có khách sạn + POI
curl http://localhost:3001/api/v1/destinations/seed
curl http://localhost:3001/api/v1/destinations/places/seed

curl -X POST http://localhost:3001/api/v1/ai/agent -H 'Content-Type: application/json' \
  -d '{"goal":"Lên kế hoạch 2 ngày ở Đà Lạt, ngân sách 5 triệu, thích cà phê và thiên nhiên"}'

curl http://localhost:3001/api/v1/recommendations/hotels/da-lat
```

## Tools hiện có
7 tool: `search_destinations`, `get_weather`, `optimize_route`, `plan_budget`,
`recommend_hotel`, `generate_itinerary`, `currency_convert` (open.er-api.com, keyless).

## Mở rộng
- `search_flights`/`search_hotels` (mock hoặc provider có key — vd makcorps cho giá phòng).
- Cho agent **ghi kế hoạch vào trip** (tool `save_itinerary` có kiểm tra ownership).
- Streaming trace real-time qua WebSocket (Phase 3) để xem agent chạy từng bước.
