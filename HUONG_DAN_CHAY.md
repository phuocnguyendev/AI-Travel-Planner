# HƯỚNG DẪN CHẠY SOURCE — Step by step
**AI Travel Planner Vietnam** (monorepo: `apps/web` · `apps/api` · `apps/worker`)

Có **2 cách chạy**:
- **Cách A — Chạy từng service (khuyến nghị để dev):** hạ tầng bằng Docker, còn API/Web/Worker chạy trực tiếp.
- **Cách B — Chạy tất cả bằng Docker** (một lệnh, để demo).

---

## 0. Yêu cầu cài sẵn
| Công cụ | Phiên bản | Ghi chú |
|---------|-----------|---------|
| Node.js | 20+ | cho API & Web |
| Yarn | 1.x (classic) | quản lý workspace |
| Go | 1.21+ | cho Worker |
| Docker + Docker Compose | mới | chạy Postgres/Redis/RabbitMQ/Elasticsearch |
| Google Gemini API key | — | bắt buộc để dùng tính năng AI. Lấy tại https://aistudio.google.com/apikey |

Kiểm tra nhanh:
```bash
node -v && yarn -v && go version && docker -v
```

---

# CÁCH A — Chạy từng service (dev)

## Bước 1 — Khởi động hạ tầng (Docker)
Tại thư mục gốc dự án:
```bash
docker-compose up -d postgres redis rabbitmq elasticsearch
```
Đợi ~30–60s cho Elasticsearch sẵn sàng. Kiểm tra:
```bash
docker-compose ps
curl http://localhost:9200            # Elasticsearch trả JSON là OK
```
> Máy yếu có thể bỏ Elasticsearch — app vẫn chạy (tìm kiếm tự fallback sang Postgres).

## Bước 2 — Cài dependencies (1 lần, ở thư mục gốc)
```bash
yarn install
```
(Yarn workspace sẽ cài cho cả `apps/api` và `apps/web`.)

## Bước 3 — Cấu hình & chạy API (NestJS)
```bash
cd apps/api
cp .env.example .env
```
Mở `.env` và điền tối thiểu:
```
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/travel_planner?schema=public
JWT_ACCESS_SECRET=<chuỗi-bí-mật-bất-kỳ>
JWT_REFRESH_SECRET=<chuỗi-bí-mật-khác>
GOOGLE_API_KEY=<google-gemini-api-key>
ELASTICSEARCH_NODE=http://localhost:9200
RABBITMQ_URL=amqp://guest:guest@localhost:5672/
REDIS_URL=redis://localhost:6379
PORT=3001
FRONTEND_URL=http://localhost:3000
```
Tạo Prisma client + migrate DB rồi chạy:
```bash
yarn prisma generate
yarn prisma migrate dev --name init
yarn start:dev
```
→ API: `http://localhost:3001/api/v1` · Swagger: `http://localhost:3001/api/docs`

## Bước 4 — Nạp dữ liệu THẬT (không còn seed giả)
DB khởi tạo **rỗng** — chỉ nhận dữ liệu thật. Tạo điểm đến rồi để worker crawl địa điểm thật từ Google Places.
```bash
# 1) Tạo điểm đến (cần JWT — đăng nhập trước để lấy token)
curl -X POST http://localhost:3001/api/v1/destinations \
  -H "Authorization: Bearer <token>" -H 'Content-Type: application/json' \
  -d '{"name":"Đà Nẵng","slug":"da-nang","description":"Thành phố biển miền Trung","province":"Đà Nẵng","region":"central","tags":["beach","city"]}'
# → tự index vào Elasticsearch + phát job crawl qua RabbitMQ

# 2) Worker (có GOOGLE_API_KEY + đã bật Places API) sẽ crawl địa điểm thật.
#    Không có key → crawler tắt, không tạo data giả.
```
> Muốn worker crawl được: bật **Places API** trên Google Cloud cho `GOOGLE_API_KEY`.

## Bước 5 — Chạy Worker (Go)
```bash
cd apps/worker
cp .env.example .env       # sửa nếu cần (mặc định trỏ localhost)
go mod download
go run .
```
→ Health: `http://localhost:3002/health` · Metrics: `http://localhost:3002/metrics`
Worker sẽ crawl địa điểm, sinh embeddings và kiểm tra thời tiết theo lịch.

### 5.1 — Chọn nguồn crawl địa điểm (`PLACES_PROVIDER`)
Worker crawl **địa điểm THẬT** (không dùng data giả). Chọn nguồn trong `apps/worker/.env`:

| Provider | Miễn phí | Cần thẻ | Cần key | Cấu hình |
|----------|----------|---------|---------|----------|
| **osm** (mặc định) | ✅ 100% | ❌ | ❌ | `PLACES_PROVIDER=osm` — chạy ngay, không cần gì thêm |
| **geoapify** | ✅ 3.000/ngày | ❌ | ✅ (email) | `PLACES_PROVIDER=geoapify` + `GEOAPIFY_API_KEY=...` |
| **google** | $200 credit/tháng | ✅ | ✅ | `PLACES_PROVIDER=google` + `GOOGLE_API_KEY` (bật Places API) |

```bash
# apps/worker/.env — mặc định (miễn phí, không cần key):
PLACES_PROVIDER=osm

# Hoặc Geoapify (đăng ký free tại https://myprojects.geoapify.com — chỉ email):
# PLACES_PROVIDER=geoapify
# GEOAPIFY_API_KEY=your-geoapify-key

# Hoặc Google Places (cần bật billing + Places API):
# PLACES_PROVIDER=google
# GOOGLE_API_KEY=your-google-key
```
- **osm** dùng OpenStreetMap Overpass + Nominatim (geocode) — keyless, data thật.
- Chọn geoapify/google mà thiếu key → worker **tự fallback về osm** (không tạo data giả).
- DB khởi tạo rỗng: tạo điểm đến qua `POST /destinations` (xem Bước 4) → worker crawl địa điểm thật cho điểm đến đó.

> Chi tiết: `docs/crawler-providers.md`.

## Bước 6 — Chạy Web (Next.js)
```bash
cd apps/web
cp .env.local.example .env.local     # NEXT_PUBLIC_API_URL=http://localhost:3001/api/v1
yarn dev
```
→ Mở trình duyệt: **http://localhost:3000**

## (Tuỳ chọn) Bật stack quan sát & công cụ
```bash
# Prometheus + Grafana + Jaeger
docker-compose --profile observability up -d prometheus grafana jaeger
# Kibana (khám phá Elasticsearch)
docker-compose --profile tools up -d kibana
```
Muốn API gửi trace sang Jaeger, thêm vào `apps/api/.env`:
```
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318
```
rồi chạy lại API.

---

# CÁCH B — Chạy tất cả bằng Docker

```bash
# 1) đặt Google API key cho biến môi trường
export GOOGLE_API_KEY=your-gemini-key       # Windows PowerShell: $env:GOOGLE_API_KEY="..."

# 2) hạ tầng
docker-compose up -d postgres redis rabbitmq elasticsearch

# 3) build & chạy API + Web (profile "apps")
docker-compose --profile apps up -d --build api web

# 4) nạp dữ liệu thật: POST /destinations (xem Bước 4 ở Cách A), worker crawl địa điểm thật

# 5) (tuỳ chọn) worker
docker-compose --profile worker up -d --build worker
```
- API container tự chạy `prisma migrate deploy` khi khởi động.
- Mở web: **http://localhost:3000**

---

## Bảng cổng dịch vụ
| Dịch vụ | URL | Ghi chú |
|---------|-----|---------|
| Web | http://localhost:3000 | Next.js |
| API | http://localhost:3001/api/v1 | NestJS |
| Swagger | http://localhost:3001/api/docs | API docs |
| Worker health | http://localhost:3002/health | Go |
| Grafana | http://localhost:3003 | admin/admin |
| Prometheus | http://localhost:9090 | |
| Jaeger | http://localhost:16686 | tracing |
| RabbitMQ UI | http://localhost:15672 | guest/guest |
| Kibana | http://localhost:5601 | |
| Elasticsearch | http://localhost:9200 | |
| Postgres | localhost:5432 | postgres/postgres |
| Redis | localhost:6379 | |

---

## Chạy test
```bash
# API (Jest)
cd apps/api && yarn test

# Worker (Go)
cd apps/worker && go test ./...
```

---

## Xử lý lỗi thường gặp

**1. `prisma generate` báo lỗi tải engine (`binaries.prisma.sh`)**
→ Do mạng chặn. Thử lại khi có mạng, hoặc dùng mirror:
```bash
PRISMA_ENGINES_MIRROR=https://binaries.prisma.sh yarn prisma generate
```

**2. Cổng bị chiếm (EADDRINUSE / port in use)**
→ Đổi cổng trong `.env` (API `PORT`, Web dùng `yarn dev -p 3005`) hoặc tắt tiến trình đang chiếm.

**3. Elasticsearch không lên / thoát ngay**
→ ES cần RAM. Tăng RAM cho Docker, hoặc tạm bỏ ES (`docker-compose up -d postgres redis rabbitmq`) — tìm kiếm sẽ fallback Postgres.

**4. Tính năng AI trả lỗi**
→ Kiểm tra `GOOGLE_API_KEY` trong `apps/api/.env`. Không có key thì generate/agent/chat sẽ lỗi (các phần khác vẫn chạy).

**5. Không có Docker**
→ Cần tự cài Postgres 16 (bật extension `pgvector`) + Redis + RabbitMQ + Elasticsearch, rồi trỏ URL tương ứng trong `.env`.

**6. Web gọi API bị CORS / sai địa chỉ**
→ Đảm bảo `NEXT_PUBLIC_API_URL=http://localhost:3001/api/v1` (web) và `FRONTEND_URL=http://localhost:3000` (api).

**7. Chuyến đi/lịch sử phiên bản lỗi sau khi kéo code mới**
→ Chạy lại migrate: `cd apps/api && yarn prisma migrate dev`.

---

## Thứ tự khởi động tối thiểu để dùng đủ tính năng
1. `docker-compose up -d postgres redis rabbitmq elasticsearch`
2. API (`yarn prisma migrate dev` + `yarn start:dev`)
3. Tạo điểm đến thật qua `POST /destinations` (worker crawl địa điểm)
4. Worker (`go run .`)
5. Web (`yarn dev`) → đăng ký tài khoản và bắt đầu dùng.

> Chi tiết từng tính năng & cách sử dụng: xem **`TINH_NANG.md`**.
