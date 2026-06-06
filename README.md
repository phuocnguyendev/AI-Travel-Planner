# AI Travel Planner Vietnam

Ung dung len lich trinh du lich Viet Nam voi AI.

## Tech Stack
- **Frontend**: Next.js 15, TypeScript, Tailwind CSS, React Query, Zustand
- **Backend**: NestJS, Prisma, PostgreSQL + pgvector
- **Worker**: Go (cron jobs, crawling, embeddings)
- **AI**: Claude (Anthropic)

## Quick Start

### 1. Prerequisites
- Node.js 20+, yarn, Go 1.21+, Docker

### 2. Start Database
```bash
docker-compose up -d postgres redis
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

### 4. Seed Data
```
GET http://localhost:3001/api/v1/destinations/seed
```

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
- `GET  /api/v1/destinations/seed` — Seed du lieu mau

## Phases
- [x] Phase 1: Auth + User + Destination
- [ ] Phase 2: Trip Planner + AI Planner
- [ ] Phase 3: Map + Timeline
- [ ] Phase 4: Go Worker + Queue
- [ ] Phase 5: Recommendation
