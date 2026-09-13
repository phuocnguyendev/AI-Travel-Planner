# Phase 4 — Observability (Metrics, Tracing, Dashboards)

Ba trụ cột: **Metrics** (Prometheus), **Tracing** (OpenTelemetry → Jaeger), **Dashboards** (Grafana).

```
travel-api (:3001)  ── /api/v1/metrics ──►┐
travel-worker (:3002) ── /metrics ────────┤─► Prometheus (:9090) ─► Grafana (:3003)
travel-api  ── OTLP traces ──────────────────► Jaeger (:16686)
```

## 1. Metrics

### API (`prom-client`)
- `GET /api/v1/metrics` — text exposition format.
- Default Node/process metrics + HTTP metrics ghi bởi `MetricsInterceptor`:
  - `http_requests_total{method,route,status}`
  - `http_request_duration_seconds{method,route,status}` (histogram)
  - `route` dùng **pattern** (`/trips/:id`) để tránh nổ cardinality.
- Files: `infrastructure/observability/metrics.service.ts`, `presentation/interceptors/metrics.interceptor.ts`, `presentation/controllers/metrics.controller.ts`.

### Worker (`client_golang`)
- `GET :3002/metrics`.
- `worker_jobs_processed_total{type,status}` (success|retry|dead)
- `worker_job_duration_seconds{type}` (histogram)
- `worker_places_upserted_total`
- `worker_embeddings_generated_total{source}` (google|mock)
- File: `apps/worker/metrics/metrics.go`, phát qua health server.

## 2. Tracing (OpenTelemetry → Jaeger)

- API khởi tạo OTEL **đầu tiên** trong `main.ts` (`import './infrastructure/observability/tracing'`) để auto-instrument HTTP/express/ioredis/amqp/pg...
- **Opt-in**: chỉ bật khi có `OTEL_EXPORTER_OTLP_ENDPOINT` (hoặc `OTEL_ENABLED=true`) → tránh log lỗi khi chưa có collector.
- Xuất OTLP/HTTP tới Jaeger `:4318`; xem trace ở Jaeger UI `:16686`.

> Worker (Go) tracing chưa bật — xem mục *Mở rộng*. Metrics của worker đã đầy đủ.

## 3. Dashboards (Grafana)

- Provisioning tự động: datasource Prometheus + Jaeger, và dashboard **"Travel Planner — Overview"** (request rate, p95 latency, worker jobs, embeddings theo nguồn).
- Files: `ops/grafana/provisioning/*`, `ops/grafana/dashboards/travel-overview.json`, `ops/prometheus/prometheus.yml`.

## 4. Chạy thử

```bash
# Bật stack quan sát (profile observability)
docker-compose --profile observability up -d prometheus grafana jaeger

# API có tracing → trỏ tới Jaeger
echo "OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318" >> apps/api/.env
cd apps/api && yarn start:dev
cd apps/worker && go run .

# Sinh traffic
curl http://localhost:3001/api/v1/destinations/seed
curl "http://localhost:3001/api/v1/search/destinations?query=da%20lat"
```

Mở:
- **Prometheus** http://localhost:9090 → thử query `rate(http_requests_total[1m])`, target `up`.
- **Grafana** http://localhost:3003 (admin/admin) → dashboard *Travel Planner — Overview*.
- **Jaeger** http://localhost:16686 → chọn service `travel-api`, xem trace một request đi qua HTTP → DB/Redis/RabbitMQ.

> Prometheus scrape API & worker qua `host.docker.internal` (chạy trên host). Nếu chạy API/worker trong Docker, đổi target trong `ops/prometheus/prometheus.yml`.

## 5. Mở rộng
- Bật OTEL tracing cho Go worker (`go.opentelemetry.io/otel`) + propagate context qua header RabbitMQ để trace **xuyên** API → worker.
- Structured JSON logging (winston/slog) + gom log bằng Loki.
- Alerting: Prometheus Alertmanager (p95 cao, tỉ lệ 5xx, hàng đợi dead tăng).
