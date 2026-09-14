# Phase 11 — Real-time Collaborative Editing

Đồng bộ chỉnh sửa lịch trình theo thời gian thực giữa các phiên (tab/thiết bị) qua WebSocket room theo trip — dùng lại RealtimeGateway + Redis adapter (scale ngang).

## Cơ chế
Room `trip:<tripId>` trên namespace `/realtime`:
- `trip:join {tripId}` (có ack `{ok, peers}`) — **chỉ chủ trip** mới join được (gateway kiểm tra `trip.userId`).
- `trip:edit {tripId, days}` — relay `days` mới tới các phiên khác trong room (`trip:days`).
- `trip:peer-joined` / `trip:peer-left` — cập nhật số phiên đang mở.
- Khi disconnect, gateway phát `trip:peer-left` cho mọi trip room socket đang tham gia.

Mô hình đơn giản **last-write broadcast** (không OT/CRDT) — đủ để đồng bộ, hợp cho phần lớn use case cá nhân đa thiết bị.

## Frontend
- `hooks/useTripCollab(tripId, onRemoteDays)`: join room, đếm `peers`, nhận `trip:days`, `pushDays()` để phát thay đổi.
- Trang `trips/[id]/plan`: badge **🟢 N phiên** + thông báo "🔄 Cập nhật từ phiên khác"; đẩy `days` mỗi khi thay đổi (chống echo bằng ref khi áp dụng thay đổi từ xa).

## Bảo mật & mở rộng
- Hiện giới hạn **chủ trip** (đồng bộ đa tab/thiết bị của chính chủ) → không có lỗ hổng authz.
- Để nhiều **người dùng khác nhau** cùng sửa: thêm bảng `TripCollaborator` và cho phép join nếu là collaborator; nâng cấp lên CRDT (Yjs) cho merge không xung đột.
