# Phase 9 — Save & Version Itinerary + Share Link

Khép kín vòng lặp AI: các chỉnh sửa (regenerate/adjust/weather/assistant) trước đây chỉ ở state local — giờ **lưu được vào trip**, có **lịch sử phiên bản** và **link chia sẻ read-only**.

## Schema (Prisma — cần `prisma migrate dev`)
- `Trip.shareId String? @unique`
- `model ItineraryVersion { id, tripId, version, label?, data Json, createdAt, @@unique([tripId, version]) }`

## Endpoints
| Method | Path | Auth | Mô tả |
|--------|------|------|-------|
| POST | `/trips/:id/itinerary` | JWT | Lưu `days` vào trip **+ tạo snapshot version** (ownership) |
| GET | `/trips/:id/itinerary/versions` | JWT | Liệt kê phiên bản |
| POST | `/trips/:id/itinerary/versions/:vid/restore` | JWT | Khôi phục phiên bản (ghi version mới) |
| POST | `/trips/:id/share` | JWT | Tạo/lấy `shareId` công khai |
| GET | `/shared/:shareId` | public | Xem read-only (không cần đăng nhập) |

Mọi thao tác ghi đều kiểm tra ownership. `saveItineraries` nay tự suy ra `date` từ `startDate + (day-1)` khi day AI không có ngày (sửa bug Invalid Date).

## Frontend
- Trang `trips/[id]/plan`: toolbar **💾 Lưu · 🔗 Chia sẻ · 🕘 Phiên bản** (danh sách + khôi phục). Link chia sẻ copy được.
- Trang public `/shared/[shareId]`: hiển thị lịch trình chỉ-xem (không Navbar/auth).
- Hooks: `useSaveItinerary`, `useVersions`, `useRestoreVersion`, `useShareTrip`.

## Chạy
```bash
cd apps/api && yarn prisma migrate dev --name itinerary_versions_share && yarn start:dev
```
