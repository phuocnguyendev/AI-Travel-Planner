# Phase 6 — Smart Route Optimization

Tối ưu thứ tự tham quan để đường đi ngắn nhất, tính khoảng cách + thời gian di chuyển theo phương tiện, và cảnh báo lịch quá dày. **Chạy offline** (haversine, không cần API key).

## Thuật toán (`RouteOptimizerService`)
- **Distance matrix**: haversine (km) giữa mọi cặp điểm.
- **Nearest-neighbor** dựng tuyến ban đầu → **2-opt** cải thiện (đảo đoạn khi rút ngắn tổng đường).
- **Thời gian theo mode**: `walking` 4.5 km/h · `car` 30 km/h (+3′/chặng) · `transit` 18 km/h (+6′/chặng chờ).
- **Over-packed**: nếu (di chuyển + thời gian ở điểm) > 10h → gắn cờ `overPacked` gợi ý chia ngày.

## Endpoints
| Method | Path | Mô tả |
|--------|------|-------|
| POST | `/routes/optimize` | Tối ưu 1 tập điểm bất kỳ `{points:[{lat,lng,name?,durationMin?}], mode, startIndex?}` |
| GET | `/routes/destination/:slug?mode=` | Tối ưu tuyến qua **tất cả địa điểm** của 1 điểm đến (toạ độ thật trong DB) |

Response: `{ mode, stops:[{order,name,lat,lng,...}], legs:[{from,to,distanceKm,travelMin}], totalDistanceKm, totalTravelMin, totalStopMin, activeHours, overPacked }`.

### Ví dụ
```bash
curl "http://localhost:3001/api/v1/routes/destination/da-lat?mode=walking"

curl -X POST http://localhost:3001/api/v1/routes/optimize -H 'Content-Type: application/json' -d '{
  "mode":"car",
  "points":[
    {"name":"A","lat":11.94,"lng":108.43},
    {"name":"B","lat":11.95,"lng":108.44},
    {"name":"C","lat":11.96,"lng":108.42}
  ]
}'
```

## Frontend
Trang `destinations/[slug]`: card **🧭 Tối ưu lộ trình** với 3 nút mode 🚶🚗🚇. Chọn mode → gọi `/routes/destination/:slug` → hiển thị tổng km + phút, cảnh báo dày, danh sách thứ tự đánh số, và **bản đồ vẽ lại theo thứ tự tối ưu** (marker đánh số + polyline). Hook: `apps/web/src/hooks/useRoutes.ts`.

## Mở rộng
- **OSRM** (`router.project-osrm.org`, free/keyless) cho khoảng cách đường thật thay haversine ở mode `car`.
- Tối ưu theo itinerary AI: map item.name → toạ độ (ES place match) rồi tối ưu từng ngày.
- Ràng buộc giờ mở cửa, bữa ăn cố định (VRP có time-window).
