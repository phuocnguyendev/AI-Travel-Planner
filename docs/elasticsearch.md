# Phase 1 — Elasticsearch Full-Text Search

Mục tiêu: nâng search từ Postgres `ILIKE` lên Elasticsearch — fuzzy (gõ sai/không dấu vẫn ra), autocomplete tức thì, lọc + facets (đếm theo vùng/tag), và geo-search "gần tôi".

## 1. Kiến trúc

```
Client (Next.js)
  │  GET /search/destinations?query=&region=&tags=&minRating=&page=
  │  GET /search/autocomplete?query=
  │  GET /search/places/nearby?lat=&lng=&radiusKm=
  ▼
NestJS API  ──►  ElasticsearchService  ──►  Elasticsearch (indices: destinations, places)
  │                     ▲
  │  POST /search/reindex (admin)  │  bulk index từ Postgres (nguồn sự thật)
  ▼                                 │
Postgres  ────────────────────────►┘
```

- **Postgres vẫn là nguồn sự thật.** Elasticsearch là chỉ mục dẫn xuất, xây lại được bất cứ lúc nào bằng `POST /search/reindex`.
- **Degrade gracefully:** nếu ES không kết nối được, `ElasticsearchService` tự tắt (`enabled=false`) và search rơi về Postgres text search. App vẫn boot bình thường.

Các file chính:
- `apps/api/src/infrastructure/external/search/elasticsearch.service.ts` — client, mapping, query.
- `apps/api/src/application/use-cases/search/*` — search-destinations, autocomplete, nearby-places, reindex.
- `apps/api/src/presentation/controllers/search.controller.ts` — HTTP endpoints.
- `apps/web/src/app/search/page.tsx` + `apps/web/src/hooks/useSearch.ts` — UI.

## 2. Thiết kế Index

### Analyzer `vi_folding`
```
tokenizer: standard
filter: [lowercase, asciifolding]
```
`asciifolding` bỏ dấu tiếng Việt ở cả lúc index và lúc query, nên **"da lat" khớp "Đà Lạt"** và ngược lại — không cần chuẩn hoá thủ công.

### Index `destinations`
| field | type | ghi chú |
|-------|------|---------|
| name | `text` (vi_folding) + `.kw` keyword + `.suggest` search_as_you_type | full-text + sort + autocomplete |
| description | `text` (vi_folding) | |
| province | `text` (vi_folding) + `.kw` | |
| region | `keyword` | filter + facet |
| tags | `keyword` | filter (terms) + facet |
| rating | `float` | filter range + boost |
| reviewCount | `integer` | |

### Index `places`
Thêm `type` (keyword), `address` (text), `priceRange` (keyword), và **`location` (`geo_point`)** cho geo search.

## 3. Truy vấn

**Fuzzy multi_match** (search destinations) — boost tên > tỉnh/tag > mô tả:
```jsonc
multi_match: {
  query, fields: ["name^3","name.suggest^2","province^2","tags^2","description"],
  fuzziness: "AUTO", operator: "or"
}
```
Kèm `filter` (region term, tags terms, rating range), `highlight` (bọc `<mark>`), và `aggs` (facets `regions`, `tags`).

**Autocomplete** — `bool_prefix` trên `search_as_you_type`:
```jsonc
multi_match: { query, type: "bool_prefix",
  fields: ["name.suggest","name.suggest._2gram","name.suggest._3gram"] }
```

**Geo** — lọc `geo_distance` rồi sort theo `_geo_distance`:
```jsonc
filter: [{ geo_distance: { distance: "10km", location: { lat, lng } } }]
sort:   [{ _geo_distance: { location: { lat, lng }, order: "asc", unit: "km" } }]
```
Response trả kèm `distanceKm` cho từng địa điểm.

## 4. Chạy thử

```bash
# 1. Bật hạ tầng (Postgres + Redis + Elasticsearch)
docker-compose up -d postgres redis elasticsearch
# (tuỳ chọn) Kibana để khám phá index:
docker-compose --profile tools up -d kibana   # http://localhost:5601

# 2. Chạy API
cd apps/api && yarn start:dev

# 3. Seed dữ liệu (tự động index vào ES)
curl http://localhost:3001/api/v1/destinations/seed
curl http://localhost:3001/api/v1/destinations/places/seed

# 4. (nếu cần) build lại toàn bộ index từ Postgres — cần JWT
curl -X POST http://localhost:3001/api/v1/search/reindex -H "Authorization: Bearer <token>"

# 5. Thử search
curl "http://localhost:3001/api/v1/search/destinations?query=da%20lat"
curl "http://localhost:3001/api/v1/search/autocomplete?query=da"
curl "http://localhost:3001/api/v1/search/places/nearby?lat=16.05&lng=108.22&radiusKm=20"
```

Response search kèm `engine` (`elasticsearch` | `postgres`), `tookMs`, `total`, `facets`, và `highlight` cho mỗi hit.

## 5. Đồng bộ dữ liệu
- `GET /destinations/seed` và `/places/seed` → bulk index ngay sau khi seed.
- `POST /destinations` (tạo mới) → index bản ghi đó.
- `POST /search/reindex` → xây lại toàn bộ từ Postgres (dùng khi đổi mapping hoặc mất index).

## 6. Env
```
ELASTICSEARCH_NODE=http://localhost:9200
# ELASTICSEARCH_USERNAME / ELASTICSEARCH_PASSWORD khi bật xpack.security ở production
```

## 7. Hướng mở rộng
- `search_as_you_type` cho places, gợi ý "did you mean" (term suggester).
- Đồng bộ real-time bằng CDC (Debezium) thay cho index-on-write.
- Kết hợp điểm ES (BM25) với điểm vector pgvector → hybrid ranking.
