# AI Travel Planner Vietnam

Ung dung len lich trinh du lich Viet Nam voi AI.

## Tech Stack
- **Frontend**: Next.js 15, TypeScript, Tailwind CSS, React Query, Zustand, Socket.IO
- **Backend**: NestJS (Clean Architecture), Prisma, PostgreSQL + pgvector
- **Search**: Elasticsearch 8 · **Messaging**: RabbitMQ · **Cache/Realtime**: Redis
- **Worker**: Go (cron, crawling, embeddings, weather)
- **AI**: Google Gemini 1.5 Flash + text-embedding-004 (tool-calling agent)
- **Observability**: Prometheus + Grafana + Jaeger (OpenTelemetry)
- **External (keyless)**: Open-Meteo (weather), open.er-api.com (currency)

## Run everything with Docker

```bash
export GOOGLE_API_KEY=your-key
# infra + app images (api + web build from the repo root via yarn workspace)
docker-compose up -d postgres redis rabbitmq elasticsearch
docker-compose --profile apps up -d --build api web
# populate real data: create destinations via POST /destinations (JWT), then the
# worker crawls real places from Google Places (needs Places API enabled).
```
API is at :3001, web at :3000. `apps/api/Dockerfile` runs `prisma migrate deploy`
on start; `apps/web` uses Next standalone output. Optional stacks:
`--profile worker`, `--profile tools` (Kibana), `--profile observability`.

## Feature docs
See `docs/`: elasticsearch, rabbitmq, realtime, observability, itinerary-budget,
route-optimization, weather-assistant, ai-agent. Overview in `PROJECT_SUMMARY.txt`.

## Quick Start

### 1. Prerequisites
- Node.js 20+, yarn, Go 1.21+, Docker

### 2. Start infrastructure
```bash
docker-compose up -d postgres redis rabbitmq elasticsearch
# optional: docker-compose --profile tools up -d kibana
# optional: docker-compose --profile observability up -d prometheus grafana jaeger
```

### 3. Setup API
```bash
cd apps/api
cp .env.example .env  # Edit with your values
yarn install
yarn prisma generate
yarn prisma migrate dev --name init
yarn start:dev
```

### 4. Populate real data
DB starts empty (no dummy seed). Create destinations via `POST /api/v1/destinations`
(JWT); the Go worker then crawls real places from Google Places (enable Places API
on your `GOOGLE_API_KEY`). No key → the crawler is disabled and writes nothing.

### 5. Start Web
```bash
cd apps/web
cp .env.local.example .env.local
yarn install
yarn dev
```

### 6. Start Worker
```bash
cd apps/worker
go mod tidy
go run main.go
```

## API Endpoints

### Auth
- `POST /api/v1/auth/register` — Dang ky
- `POST /api/v1/auth/login` — Dang nhap
- `POST /api/v1/auth/logout` — Dang xuat
- `POST /api/v1/auth/refresh` — Refresh token
- `GET  /api/v1/auth/me` — Thong tin user

### Users
- `GET   /api/v1/users/me` — Profile
- `PATCH /api/v1/users/me` — Cap nhat profile
- `GET   /api/v1/users/me/trips` — Chuyen di cua toi

### Destinations
- `GET  /api/v1/destinations` — Danh sach (filter by region, search)
- `GET  /api/v1/destinations/:slug` — Chi tiet
- `POST /api/v1/destinations` — Tao moi (admin)
- `POST /api/v1/destinations` — Tao diem den (real data; auto index + crawl)

## Phases
- [x] Core: Auth · Users · Destinations · Trips · AI Planner · Map + Timeline · Go Worker
- [x] Phase 1: Elasticsearch full-text search
- [x] Phase 2: RabbitMQ event pipeline
- [x] Phase 3: Real-time (SSE chat + WebSocket notifications)
- [x] Phase 4: Observability (Prometheus + Grafana + Jaeger)
- [x] Phase 5: Itinerary intelligence + Budget planner
- [x] Phase 6: Smart route optimization
- [x] Phase 7: Weather worker + Trip assistant
- [x] Phase 8: AI Travel Agent (tool-calling) + Hotel recommendation
- [ ] Phase 5: Recommendation
