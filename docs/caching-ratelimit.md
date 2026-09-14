# Phase 10 — Redis Caching + AI Rate Limiting

Cho Redis "làm việc thật" (ngoài WebSocket backplane): cache-aside cho các endpoint đọc nóng và giới hạn tần suất các endpoint AI tốn kém.

## RedisService (`infrastructure/cache/redis.service.ts`)
- ioredis, **degrade gracefully**: Redis chết → cache miss + write no-op, app vẫn chạy.
- `getOrSet(key, ttl, fn)` cache-aside; `incrWindow(key, window)` fixed-window counter.

## Cache-aside (TTL)
| Dữ liệu | Key | TTL |
|---------|-----|-----|
| Trending | `trending:<limit>` | 5 phút |
| Autocomplete | `autocomplete:<limit>:<q>` | 2 phút |
| Weather forecast | `weather:<lat>:<lng>:<date>` | 30 phút |
| Hotel recommendations | `hotels:<slug>:<limit>` | 10 phút |

Giảm tải Elasticsearch / Open-Meteo / DB cho các truy vấn lặp lại.

## AI rate limiting (`AiRateLimitGuard`)
- Fixed-window **30 request/giờ mỗi user** (Redis `INCR`+`EXPIRE`).
- Áp cho `POST /ai/agent` và `POST /ai/generate-itinerary` (các call Gemini đắt).
- Không có Redis → `incrWindow` trả 0 → không giới hạn (fail-open).
- Vượt giới hạn → HTTP 429.

## Chạy
```bash
docker-compose up -d redis   # đã có sẵn trong stack
```
Không cần đổi frontend — cache/limit trong suốt với client.
