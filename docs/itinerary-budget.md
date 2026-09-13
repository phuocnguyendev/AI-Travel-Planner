# Phase 5 — Itinerary Intelligence + Budget

Nâng cấp AI Itinerary Generator: tạo lại từng ngày, điều chỉnh theo sở thích, và Budget Planner.

## Endpoints (đều dưới `/api/v1/ai`, JWT)

| Method | Path | Mô tả |
|--------|------|-------|
| POST | `/ai/itinerary/regenerate-day` | Tạo lại 1 ngày, tránh lặp địa điểm các ngày khác |
| POST | `/ai/itinerary/adjust` | Điều chỉnh cả lịch trình theo `command` hoặc `instruction` |
| POST | `/ai/budget/plan` | Chia ngân sách (AI, fallback heuristic) |
| POST | `/ai/budget/check` | So chi phí itinerary với ngân sách (xác định, không AI) |

### Adjust — `command` presets
`more_food` · `more_sightseeing` · `less_walking` · `cheaper` (hoặc `instruction` tự do).

### Ví dụ
```bash
# Tạo lại ngày 2
curl -X POST .../ai/itinerary/regenerate-day -H "Authorization: Bearer <t>" -H 'Content-Type: application/json' \
  -d '{"destination":"Đà Lạt","totalDays":3,"day":2,"budget":5000000,"currentDays":[...]}'

# Rẻ hơn
curl -X POST .../ai/itinerary/adjust -H "Authorization: Bearer <t>" -H 'Content-Type: application/json' \
  -d '{"days":[...],"command":"cheaper"}'

# Chia ngân sách 5 ngày / 10tr
curl -X POST .../ai/budget/plan -d '{"total":10000000,"days":5}'
# → { source, breakdown:{hotel,food,transportation,activities,emergency}, perDay, notes }

# Kiểm tra vượt ngân sách
curl -X POST .../ai/budget/check -d '{"budget":8000000,"days":[...],"groupSize":2}'
# → { estimatedCost, delta, overBudget, byDay, message }
```

## Thiết kế
- **Regenerate/Adjust**: stateless — nhận `days` (itinerary hiện tại) trong body, trả `days` mới → frontend cập nhật local state, không cần load DB. Regenerate gom tên địa điểm các ngày khác vào `avoidPlaces` để không trùng.
- **Budget check** là **xác định** (cộng `estimatedCost × groupSize`) — nhanh, không tốn lượt gọi AI. Budget plan gọi AI nhưng có **fallback heuristic** (hotel 35% / food 20% / transport 15% / activities 20% / emergency 10%) nếu AI lỗi.

## Frontend
Trang `trips/[id]/plan`:
- Chuẩn hoá `days` (chấp nhận cả `result.days` lẫn `result.itinerary` cũ — sửa luôn lệch shape trước đây).
- Thanh **điều chỉnh** (4 chip) áp cho cả lịch trình.
- Nút **🔄 Tạo lại ngày này** ở từng ngày.
- Panel **Ngân sách**: "Chia ngân sách" (breakdown) + "Kiểm tra vượt ngân sách" (cảnh báo đỏ/xanh).
- Hook: `apps/web/src/hooks/useItinerary.ts`.

## Tiếp theo
Phase 6 — Route Optimization: tối ưu thứ tự địa điểm + thời gian di chuyển theo mode.
