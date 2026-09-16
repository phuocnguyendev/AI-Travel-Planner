# DANH SÁCH TÍNH NĂNG & HƯỚNG DẪN SỬ DỤNG
**AI Travel Planner Vietnam**

Tài liệu liệt kê **toàn bộ chức năng** của hệ thống kèm **các bước sử dụng** (trên web) và **API tương ứng**. API prefix: `/api/v1`. Swagger: `http://localhost:3001/api/docs`.

Ký hiệu: 🔒 = cần đăng nhập (JWT) · 🌐 = công khai.

---

## MỤC LỤC
1. [Xác thực (Auth)](#1-xác-thực-auth)
2. [Hồ sơ người dùng (Users)](#2-hồ-sơ-người-dùng)
3. [Điểm đến (Destinations)](#3-điểm-đến)
4. [Tìm kiếm (Elasticsearch)](#4-tìm-kiếm)
5. [Gợi ý (Recommendations)](#5-gợi-ý)
6. [Chuyến đi (Trips)](#6-chuyến-đi)
7. [AI Planner — Lập lịch trình](#7-ai-planner)
8. [Ngân sách (Budget)](#8-ngân-sách)
9. [Trợ lý & Thời tiết](#9-trợ-lý--thời-tiết)
10. [Tối ưu lộ trình (Route)](#10-tối-ưu-lộ-trình)
11. [AI Travel Agent](#11-ai-travel-agent)
12. [Lưu · Phiên bản · Chia sẻ](#12-lưu--phiên-bản--chia-sẻ)
13. [Cộng tác real-time](#13-cộng-tác-real-time)
14. [Thông báo real-time](#14-thông-báo-real-time)
15. [Thiết bị (Push/FCM)](#15-thiết-bị)
16. [Upload ảnh](#16-upload-ảnh)
17. [Chức năng vận hành (Admin/DevOps)](#17-chức-năng-vận-hành)

---

## 1. Xác thực (Auth)

### 1.1. Đăng ký 🌐
- **Mô tả:** Tạo tài khoản mới bằng email + mật khẩu.
- **Các bước (web):**
  1. Vào trang chủ → bấm **"Đăng ký"** trên thanh điều hướng.
  2. Nhập **Họ tên, Email, Mật khẩu (≥ 8 ký tự), Nhập lại mật khẩu**.
  3. Bấm **Đăng ký** → hệ thống tự đăng nhập và chuyển về trang chủ.
- **API:** `POST /auth/register` — body `{ email, password, name }` → trả `{ user, accessToken, refreshToken }`.

### 1.2. Đăng nhập 🌐
- **Mô tả:** Đăng nhập tài khoản đã có.
- **Các bước:**
  1. Bấm **"Đăng nhập"** → nhập **Email + Mật khẩu**.
  2. Bấm **Đăng nhập** → vào trang chủ, thanh điều hướng hiện avatar + menu.
- **API:** `POST /auth/login` — body `{ email, password }` → `{ user, accessToken, refreshToken }`.
- **Ghi chú kỹ thuật:** access token sống 15 phút, refresh token 7 ngày (rotation). Web tự động refresh khi token hết hạn.

### 1.3. Đăng xuất 🔒
- **Mô tả:** Thoát tài khoản, xoá refresh token.
- **Các bước:** Bấm **"Đăng xuất"** trên thanh điều hướng.
- **API:** `POST /auth/logout`.

### 1.4. Làm mới token 🔒
- **Mô tả:** Tự động gia hạn phiên khi access token hết hạn (web làm tự động, không cần thao tác).
- **API:** `POST /auth/refresh` (gửi refresh token ở header Authorization).

### 1.5. Xem thông tin phiên 🔒
- **API:** `GET /auth/me` → thông tin user hiện tại (không kèm mật khẩu).

---

## 2. Hồ sơ người dùng

### 2.1. Xem hồ sơ 🔒
- **API:** `GET /users/me`.

### 2.2. Cập nhật hồ sơ 🔒
- **Mô tả:** Đổi tên, avatar…
- **API:** `PATCH /users/me` — body các trường cần đổi.

### 2.3. Chuyến đi của tôi 🔒
- **API:** `GET /users/me/trips`.

---

## 3. Điểm đến

### 3.1. Danh sách điểm đến 🌐
- **Mô tả:** Xem/khám phá các điểm đến, lọc theo vùng/tag, tìm theo tên.
- **Các bước:**
  1. Bấm **"Điểm đến"** trên thanh điều hướng.
  2. Dùng ô tìm/bộ lọc để thu hẹp kết quả.
- **API:** `GET /destinations?search=&region=&tag=&page=&limit=`.

### 3.2. Chi tiết điểm đến 🌐
- **Mô tả:** Mô tả, đánh giá, danh sách địa điểm (ăn/chơi/ở), bản đồ, khách sạn gợi ý, điểm đến tương tự.
- **Các bước:** Trong danh sách, bấm vào một điểm đến để mở trang chi tiết.
- **API:** `GET /destinations/:slug` · địa điểm: `GET /destinations/:slug/places`.

### 3.3. Tạo điểm đến (admin) 🔒
- **API:** `POST /destinations` — body dữ liệu điểm đến (tự động index vào Elasticsearch + phát job crawl qua RabbitMQ).

---

## 4. Tìm kiếm
> Powered by **Elasticsearch** — gõ **không dấu vẫn ra** (ví dụ "da lat" → "Đà Lạt").

### 4.1. Tìm kiếm điểm đến (fuzzy + lọc + facets) 🌐
- **Mô tả:** Tìm full-text mờ (gõ sai/thiếu dấu vẫn ra), lọc theo **vùng / sở thích (tag) / đánh giá**, có **facets đếm số lượng**, highlight từ khoá.
- **Các bước:**
  1. Bấm **"🔍 Tìm kiếm"** trên thanh điều hướng.
  2. Gõ từ khoá (gợi ý tức thì hiện ra khi gõ).
  3. Lọc bằng chip **Vùng miền / Sở thích**, kéo thanh **Đánh giá tối thiểu**.
  4. Xem kết quả (có badge ⚡ Elasticsearch + thời gian truy vấn) → bấm để xem chi tiết.
- **API:** `GET /search/destinations?query=&region=&tags=&minRating=&page=&limit=`.

### 4.2. Gợi ý tức thì (Autocomplete) 🌐
- **Mô tả:** Dropdown gợi ý khi đang gõ.
- **API:** `GET /search/autocomplete?query=`.

### 4.3. Tìm địa điểm gần toạ độ (Geo) 🌐
- **Mô tả:** Tìm địa điểm quanh một vị trí, sắp theo khoảng cách.
- **API:** `GET /search/places/nearby?lat=&lng=&radiusKm=&query=&type=`.

### 4.4. Rebuild index (admin) 🔒
- **API:** `POST /search/reindex` — nạp lại toàn bộ ES từ Postgres.

---

## 5. Gợi ý

### 5.1. Điểm đến thịnh hành 🌐
- **Các bước:** Xem mục "Trending" ở trang chủ.
- **API:** `GET /recommendations/trending?limit=` (cache 5 phút).

### 5.2. Tìm kiếm ngữ nghĩa (semantic) 🌐
- **Mô tả:** Tìm theo **ý nghĩa** dùng vector embeddings (pgvector); tự fallback text nếu chưa có embedding.
- **Các bước:** Dùng ô "AI Search" ở trang chủ, gõ mô tả mong muốn (vd "biển đẹp yên tĩnh").
- **API:** `GET /recommendations/search?query=&region=`.

### 5.3. Điểm đến tương tự 🌐
- **Các bước:** Ở trang chi tiết điểm đến, xem mục "Điểm đến tương tự".
- **API:** `GET /recommendations/similar?destinationId=`.

### 5.4. Gợi ý cá nhân hoá 🔒
- **API:** `GET /recommendations/personalized`.

### 5.5. Gợi ý chuyến đi bằng AI 🌐
- **Các bước:** Ở trang chủ, dùng widget "Gợi ý chuyến đi", nhập mong muốn → xem gợi ý ở trang `/recommendations`.
- **API:** `POST /recommendations/suggest`.

### 5.6. Gợi ý khách sạn (compatibility score) 🌐
- **Mô tả:** Xếp hạng khách sạn theo **độ tương thích với lịch trình** (gần các địa điểm) + đánh giá, kèm giải thích "tiết kiệm ~X phút di chuyển".
- **Các bước:** Ở trang chi tiết điểm đến, xem mục "🏨 Khách sạn gợi ý".
- **API:** `GET /recommendations/hotels/:slug` (cache 10 phút).

---

## 6. Chuyến đi

### 6.1. Tạo chuyến đi 🔒
- **Các bước:**
  1. Bấm **"Chuyến đi"** → **"+ Tạo chuyến đi"**.
  2. Nhập **Tên, Khu vực, Ngày đi/về, Ngân sách, Mô tả**.
  3. Bấm **"Tạo và lên kế hoạch với AI"** → chuyển sang AI Planner.
- **API:** `POST /trips` — `{ title, description?, startDate, endDate, budget? }`.

### 6.2. Danh sách chuyến đi 🔒
- **Các bước:** Vào **"Chuyến đi"** → xem các thẻ chuyến đi (trạng thái, ngày, số ngày, ngân sách).
- **API:** `GET /trips`.

### 6.3. Chi tiết chuyến đi 🔒
- **Mô tả:** Xem lịch trình dạng **Timeline / Bản đồ / Cả hai**.
- **Các bước:** Bấm **"Xem chi tiết"** trên một chuyến đi → dùng nút chuyển chế độ xem.
- **API:** `GET /trips/:id`.

### 6.4. Cập nhật chuyến đi 🔒
- **API:** `PATCH /trips/:id`.

### 6.5. Xoá chuyến đi 🔒
- **Các bước:** Trong danh sách, bấm 🗑️ → xác nhận.
- **API:** `DELETE /trips/:id`.

---

## 7. AI Planner
> Trang **`/trips/:id/plan`** — bấm "🤖 AI Planner" từ một chuyến đi.

### 7.1. Tạo lịch trình bằng AI 🔒
- **Các bước:**
  1. Nhập **Điểm đến**, chọn **Sở thích**, **Phong cách**, **Số người**, **Yêu cầu đặc biệt**.
  2. Bấm **"✨ Tạo lịch trình với AI"** (chờ ~30–60s).
  3. Xem kết quả theo từng ngày (tab bên trái).
- **API:** `POST /ai/generate-itinerary` (giới hạn 30 lượt/giờ).

### 7.2. Tạo lại một ngày 🔒
- **Mô tả:** Chỉ tạo lại 1 ngày, tự tránh trùng địa điểm các ngày khác.
- **Các bước:** Ở ngày đang xem, bấm **"🔄 Tạo lại ngày này"**.
- **API:** `POST /ai/itinerary/regenerate-day`.

### 7.3. Điều chỉnh cả lịch trình 🔒
- **Mô tả:** Áp nhanh mong muốn cho toàn bộ lịch trình.
- **Các bước:** Bấm các chip **🍜 Nhiều ẩm thực · 🏛️ Nhiều tham quan · 🚶 Ít đi bộ · 💸 Rẻ hơn**.
- **API:** `POST /ai/itinerary/adjust` — `command` = `more_food|more_sightseeing|less_walking|cheaper` hoặc `instruction` tự do.

---

## 8. Ngân sách

### 8.1. Chia ngân sách 🔒
- **Mô tả:** Chia tổng ngân sách thành **hotel / food / transportation / activities / emergency** (AI, có fallback).
- **Các bước:** Trong AI Planner, panel Ngân sách → bấm **"Chia ngân sách"**.
- **API:** `POST /ai/budget/plan` — `{ total, days, groupSize?, travelStyle? }`.

### 8.2. Kiểm tra vượt ngân sách 🔒
- **Mô tả:** Cộng chi phí lịch trình × số người, so với ngân sách → cảnh báo đỏ/xanh.
- **Các bước:** Bấm **"Kiểm tra vượt ngân sách"**.
- **API:** `POST /ai/budget/check` — `{ budget, days, groupSize? }`.

---

## 9. Trợ lý & Thời tiết

### 9.1. Trợ lý chuyến đi 🔒
- **Mô tả:** Chat **đọc lịch trình hiện tại** rồi **đề xuất chỉnh sửa** (không tạo mới).
- **Các bước:**
  1. Trong AI Planner, ô **"🤖 Trợ lý chuyến đi"**, gõ yêu cầu (vd "ngày mai đi 3 chỗ gần nhau, ăn tối chỗ local").
  2. Xem đề xuất → bấm **"✅ Áp dụng thay đổi"** nếu ưng.
- **API:** `POST /ai/assistant` — `{ days, message, context? }`.

### 9.2. Điều chỉnh theo thời tiết 🔒
- **Mô tả:** Lấy dự báo mưa (Open-Meteo), dời hoạt động **ngoài trời** khỏi giờ mưa, đưa hoạt động **trong nhà** vào giờ mưa.
- **Các bước:** Bấm **"🌦️ Điều chỉnh theo thời tiết"** (hiện khi nhận diện được toạ độ điểm đến).
- **API:** `POST /ai/itinerary/weather-adjust` — `{ days, lat, lng, date?, place? }`.

### 9.3. Chat AI (hỏi đáp du lịch) 🔒
- **Mô tả:** Trợ lý du lịch chung, **trả lời stream từng chữ** như ChatGPT.
- **Các bước:** Bấm **"💬 Chat AI"** trên thanh điều hướng → gõ câu hỏi.
- **API:** `POST /ai/chat` (một lần) · `POST /ai/chat/stream` (SSE streaming).

---

## 10. Tối ưu lộ trình
- **Mô tả:** Sắp xếp thứ tự tham quan **ngắn nhất**, tính **khoảng cách + thời gian** theo phương tiện, cảnh báo ngày quá dày.
- **Các bước (web):**
  1. Vào trang chi tiết một điểm đến (có ≥ 2 địa điểm).
  2. Card **"🧭 Tối ưu lộ trình"** → chọn **🚶 Đi bộ / 🚗 Ô tô / 🚇 Công cộng**.
  3. Xem tổng km + phút, cảnh báo, danh sách thứ tự đánh số; **bản đồ vẽ lại theo thứ tự tối ưu**.
- **API:** `GET /routes/destination/:slug?mode=walking|car|transit` · tuỳ chỉnh: `POST /routes/optimize` với danh sách điểm.

---

## 11. AI Travel Agent
- **Mô tả:** AI **tự gọi công cụ** (tìm địa điểm · thời tiết · tối ưu tuyến · ngân sách · khách sạn · tạo lịch trình · quy đổi tiền) để lên kế hoạch trọn gói.
- **Các bước:**
  1. Bấm **"🧠 AI Agent"** trên thanh điều hướng.
  2. Nhập mục tiêu (vd "Lên kế hoạch 3 ngày ở Đà Nẵng, ngân sách 8 triệu cho 2 người, thích biển và ẩm thực") hoặc chọn ví dụ.
  3. Bấm **"▶ Chạy Agent"** → xem **các bước agent đã thực hiện** + **kế hoạch cuối**.
- **API:** `POST /ai/agent` — `{ goal }` (giới hạn 30 lượt/giờ).

---

## 12. Lưu · Phiên bản · Chia sẻ
> Trong AI Planner, sau khi có lịch trình.

### 12.1. Lưu lịch trình 🔒
- **Các bước:** Bấm **"💾 Lưu lịch trình"** → lưu vào chuyến đi (đồng thời tạo 1 phiên bản).
- **API:** `POST /trips/:id/itinerary` — `{ itineraries, label? }`.

### 12.2. Lịch sử phiên bản & khôi phục 🔒
- **Các bước:** Bấm **"🕘 Phiên bản"** → xem danh sách → bấm **"Khôi phục"** phiên bản mong muốn.
- **API:** `GET /trips/:id/itinerary/versions` · `POST /trips/:id/itinerary/versions/:versionId/restore`.

### 12.3. Chia sẻ link công khai 🔒 → 🌐
- **Các bước:** Bấm **"🔗 Chia sẻ"** → copy link → gửi cho người khác (họ xem **read-only**, không cần đăng nhập).
- **API:** tạo link `POST /trips/:id/share` · xem công khai `GET /shared/:shareId` (trang web `/shared/[shareId]`).

---

## 13. Cộng tác real-time
- **Mô tả:** Mở cùng một chuyến đi trên **nhiều tab/thiết bị** → chỉnh sửa **đồng bộ tức thì** qua WebSocket.
- **Các bước:** Mở AI Planner của cùng chuyến đi ở 2 tab → thấy badge **"🟢 N phiên"**; thay đổi ở tab này hiện ngay ở tab kia ("🔄 Cập nhật từ phiên khác").
- **Kỹ thuật:** WebSocket room theo `tripId` (chỉ chủ trip), Redis adapter để scale.

---

## 14. Thông báo real-time
- **Mô tả:** Chuông 🔔 nhận thông báo **tức thì** (WebSocket) + thông báo hệ thống (vd worker crawl xong, cảnh báo mưa).
- **Các bước:**
  1. Đăng nhập → thấy chuông 🔔 trên thanh điều hướng (chấm xanh = đang kết nối).
  2. Khi có thông báo, số đỏ nhảy lên; bấm chuông để xem danh sách.
  3. **Thử nhanh:** gọi `POST /notifications/test` (kèm JWT) → chuông nhảy ngay.
- **API:** `GET /notifications` · `GET /notifications/unread/count` · `PATCH /notifications/:id/read` · `PATCH /notifications/read-all` · `POST /notifications/test`.

---

## 15. Thiết bị
> Hỗ trợ push cho mobile (React Native / iOS) qua FCM.
- **Đăng ký thiết bị:** `POST /devices/register` 🔒
- **Danh sách thiết bị:** `GET /devices` 🔒
- **Huỷ đăng ký:** `DELETE /devices/:token` 🔒

---

## 16. Upload ảnh
- **Upload avatar:** `POST /upload/avatar` 🔒 (multipart)
- **Upload ảnh chuyến đi:** `POST /upload/trip-image` 🔒 (multipart)

---

## 17. Chức năng vận hành

### 17.1. Seed dữ liệu mẫu 🌐
- **Tạo điểm đến (data thật):** `POST /destinations` 🔒 — tự index ES + phát job crawl. (Đã **bỏ seed giả**; DB chỉ nhận data thật.)
- **Địa điểm thật:** worker crawl Google Places cho từng điểm đến (cần bật Places API trên `GOOGLE_API_KEY`; không có key → crawler tắt).

### 17.2. Metrics & Observability
- **Prometheus metrics:** `GET /api/v1/metrics` (API) · `:3002/metrics` (worker).
- **Grafana dashboard:** `http://localhost:3003` (admin/admin) — request rate, p95, worker jobs, embeddings.
- **Jaeger tracing:** `http://localhost:16686` (bật khi set `OTEL_EXPORTER_OTLP_ENDPOINT`).
- **RabbitMQ UI:** `http://localhost:15672` (guest/guest) — xem exchange/queue/dead-letter.
- **Kibana:** `http://localhost:5601` — khám phá index Elasticsearch.

### 17.3. Worker nền (Go)
- **DailyCrawl** (0h): crawl địa điểm.
- **EmbeddingJob** (mỗi 6h + khi khởi động): sinh embeddings cho item mới.
- **WeatherCheck** (mỗi 3h + khi khởi động): kiểm tra mưa → phát cảnh báo real-time.

---

## Tóm tắt luồng trải nghiệm điển hình
1. **Đăng ký/Đăng nhập** → 2. **Tìm/khám phá điểm đến** → 3. **Tạo chuyến đi** → 4. **AI Planner tạo lịch trình** → 5. **Tinh chỉnh** (tạo lại ngày / điều chỉnh / thời tiết / trợ lý) → 6. **Kiểm tra ngân sách** → 7. **Tối ưu lộ trình** → 8. **Lưu + tạo phiên bản** → 9. **Chia sẻ link** cho bạn bè.

Hoặc nhanh gọn: bấm **🧠 AI Agent**, nhập một câu mô tả → nhận kế hoạch trọn gói.
