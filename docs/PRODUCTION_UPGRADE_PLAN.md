# Production Upgrade Plan — AI Travel Planning Platform
> Review-only document (STEP 1–3). No code changed. Implementation starts only after this is approved.

Architecture target (LLM plans, deterministic backend enforces):
```
User Request → Constraint Extraction → Constraint Model → AI Planner →
Travel Data → Route Optimization → Deterministic Validation →
AI Repair → Final Validation → User Itinerary
```

---

## 1. Current Architecture Assessment

**Monorepo** (yarn workspaces): `apps/web` (Next 15), `apps/api` (NestJS, Clean Architecture: domain/application/infrastructure/presentation), `apps/worker` (Go).
**Data**: Postgres + Prisma; pgvector on `Destination.embedding` / `Place.embedding`. Elasticsearch 8 (search). Redis (WS backplane + cache-aside + AI rate-limit counter). RabbitMQ (worker jobs + notify events). FCM (push).
**AI**: single `GeminiService` (gemini-1.5-flash) — `generateItinerary`, `regenerateDay`, `adjustItinerary`, `planBudget`, `assistant`, `weatherAdjust`, `chat`, `chatStream`, `runAgent`, `suggestTrips`. **Output parsed by greedy regex `/\{[\s\S]*\}/` + `JSON.parse` — NO schema validation.**
**Agent**: `runAgent` tool-loop (max 6 steps) with 7 tools: search_destinations, get_weather, optimize_route, plan_budget, recommend_hotel, generate_itinerary, currency_convert.
**Real-time**: Socket.IO `/realtime` (JWT handshake), Redis adapter; per-user notifications; per-trip collaborative rooms (owner-only); Go weather worker → `notify.weather_alert` → broadcast.
**Observability**: Prometheus (HTTP metrics API + worker counters), OTEL tracing (API, opt-in) → Jaeger, Grafana. **No AI-specific metrics (tokens/cost/validation).**
**Reliability today**: graceful degradation for ES/Redis/RabbitMQ/Jaeger; search falls back to Postgres; `AiRateLimitGuard` (30/hr) on `/ai/agent` + `/ai/generate-itinerary`; caching on trending/autocomplete/weather/hotels. `prisma generate` needed (env gap in this sandbox only).

**Key structural facts that shape this plan:**
- `Trip` has **no destination field**; `destination` is free-text passed at plan time → **single-city only**.
- `Itinerary.items` is **unstructured JSON** (no place FK, no geo/opening-hours linkage).
- `Place.openingHours` exists on the entity but is **unused** (no hours data, no validation).
- No **constraint model**, no **deterministic validation**, no **repair pipeline**, no **itinerary scoring**.
- Change flows are inconsistent: `assistant` proposes (`suggestedDays` + Apply) but `weatherAdjust` **applies directly** to local state (no explicit approve gate server-side).
- No **idempotency**, no **AI cost/token tracking**, no **data-freshness metadata** on external data.

**Verdict:** feature-rich and well-layered, but it is still an **AI itinerary generator**, not a **constraint-validated planning platform**. The LLM is trusted directly. The highest-leverage upgrades are the deterministic **Constraint Model → Validation → Repair** spine and a **multi-city** data model.

---

## 2. Existing Features That Can Be Reused (do NOT rebuild)

| Capability | Reuse as |
|---|---|
| `RouteOptimizerService` (haversine + 2-opt, modes) | travel-time/distance source for **validation** & scoring |
| `WeatherService` (Open-Meteo, cached) | weather constraints + event detection |
| `HotelService` (compatibility score) | hotel constraint/availability layer |
| `CurrencyService` | international budget / expense conversion |
| `RunAgentUseCase` + tool registry | extend with new deterministic tools |
| `ElasticsearchService` + pgvector | place/opening-hours lookup, semantic match |
| RabbitMQ topology + `NotificationConsumer` | event → impact-analysis → re-plan pipeline |
| `RealtimeGateway` (rooms, Redis adapter) | propose/approve change stream, tool timeline |
| `ItineraryVersion` model + save/restore | attach every AI/auto change as a version |
| `RedisService` (getOrSet, incrWindow) | data-freshness cache + idempotency keys + cost counters |
| `MetricsService` / OTEL | add AI/tool/validation metrics + spans |
| Jest + Go test + CI | extend for constraint/validation/score tests |

---

## 3. Missing Capabilities (gap analysis)

| # | Feature | Existing | Missing | Change | Prio | Risk | Deps |
|---|---|---|---|---|---|---|---|
| F1 | Constraint Engine | free-text `specialRequests` only | structured hard/soft constraint model + extraction | new `ConstraintModel` + extractor use-case | **P0** | Med | LLM extract + zod |
| F2 | Validation Engine | none | deterministic validator (time/dist/hours/budget/overlap…) | new `ItineraryValidationService` | **P0** | Med | F1, RouteOptimizer, hours data |
| F3 | AI Repair/Regen | full-day regen only | targeted repair loop (reorder→reschedule→replace→…) | new `RepairService` orchestrating existing tools | **P0** | High | F2 |
| F4 | Multi-city | single string | itinerary model w/ cities/legs + BC migration | schema + planner change | **P0** | High | migration |
| F5 | Transportation | walk/car/transit haversine | flight/train/bus modes + inter-city legs + est. flag | extend RouteOptimizer + `TransportService` | P1 | Med | F4 |
| F6 | Booking/availability | hotel recommend only | availability flags + booking deep-links; restaurants | `AvailabilityService` + freshness | P1 | Med | providers |
| F7 | Preference profile | scattered per-request | persistent `TravelPreference` + feedback events | schema + service | P1 | Low | — |
| F8 | Real-time adaptation | weather alert broadcast | event→impact→propose→approve→apply→version | extend consumer + gateway | P1 | High | F2,F3 |
| F9 | Explainability | none | user-safe reasons + tool timeline | derive from tool results | P1 | Low | agent |
| F10 | Itinerary score | none | deterministic scoring formulas | `ScoringService` | P1 | Low | F2 |
| F11 | Currency (platform) | agent tool only | trip currency + rate timestamp + live/est flag | schema + service | P1 | Low | CurrencyService |
| F12 | Expense tracking | budget estimate only | `Expense` model, actual vs estimated | schema + endpoints | P2 | Low | — |
| R1 | Structured AI output | regex JSON.parse | schema-validated output + retry | zod validate + repair-parse | **P0** | Med | zod |
| R2 | AI fallback | partial | never fail whole product on LLM outage | fallbacks per use-case | **P0** | Low | — |
| R3 | Idempotency | none | idempotency keys for trips/versions/AI jobs | Redis + guard/interceptor | **P0** | Low | Redis |
| R4 | AI cost/observability | none | tokens/cost/latency per provider/model/user/feature | metrics + span attrs | P1 | Low | Metrics |
| R5a | Data freshness (minimum) | none | `{source,fetchedAt,status}` on external data | envelope type | **P0** | Low | — |
| R5b | Data freshness (advanced) | none | TTL/expiry, confidence, revalidation | extend envelope | P1 | Low | R5a |
| R6 | Prompt-injection hardening | minimal | treat external data as untrusted; tool permissioning | agent guardrails | **P0** | Med | agent |

---

## 4. P0 / P1 / P2 Roadmap

> Reviewed & re-ordered. Data freshness split (minimum = P0, advanced = P1); multi-city = P0 foundation / P1 intelligence; transportation stays P1; scoring stays after validation.

**🔴 P0 — Core Production (make the planning core trustworthy; in this order):**
1. **R1 — Structured AI Output** (zod schema + safe-parse + one repair retry).
2. **F1 — Constraint Engine** (extract → `ConstraintModel`, hard vs soft).
3. **F2 — Validation Engine** (deterministic, structured violations).
4. **Minimum Data Freshness** — every external data object carries `{source, fetchedAt, status}`; never present stale/estimated as live. (Advanced TTL/confidence = P1/R5.)
5. **F3 — AI Repair** (reorder → reschedule → replace → densify → regen-day → regen-all last).
6. **F4 — Multi-city Foundation** (BC-additive `TripCity` + `Itinerary.cityId?`; cross-city *intelligence*/optimization is P1).
7. **R2 — AI Fallback** (LLM/provider down ≠ product down).
8. **R3 — Idempotency** (no duplicate trips/versions/expensive AI jobs).
9. **R6 — Prompt-Injection Hardening** (external data = untrusted; no tool auto-exec).

**🟠 P1 — Product Intelligence:**
10. **F5 — Transportation** (flight/train/bus modes, inter-city legs).
11. **F7 — Travel Preferences** (persistent profile + feedback events).
12. **F8 — Adaptive Re-planning** (event → propose → approve → apply → version).
13. **F9 — Explainability** (user-safe reasons + tool timeline).
14. **F10 — Itinerary Scoring** (deterministic; **after** validation).
15. **F11 — Currency** (trip-level, rate timestamp, live vs estimated).
16. **R4 — AI Cost / Metrics** (tokens/cost/latency per provider·model·user·feature).
17. **R5 — Advanced Data Freshness** (TTL/expiry, confidence, revalidation).
18. **F6 — Availability / Booking** (deep-links; "Recommended" ≠ "Currently available").

**🟡 P2 — Expansion:**
19. **F12 — Expense Tracking** (estimated vs actual).
20. Advanced personalization (ML on preference/event data).
21. Payment / booking transactions — **only if the business genuinely needs it**.

### P0 scope discipline (guardrails)
P0 = **making the planning core reliable**, not adding surface features. Keep OUT of P0:
flight booking · restaurant reservation · calendar sync · expense tracking · loyalty · packing list · visa assistant.
Chasing feature count instead of a trustworthy core is the failure mode to avoid.

### Non-negotiable principles (every step)
- **External provider unavailable ≠ whole system fails.** Search, recommendations, routing and saved itineraries must keep working when any external/LLM dependency is down.
- **No breaking backward compatibility.** Additive migrations, keep existing API/AI-response contracts, feature-flag risky paths.
- **Do not rewrite working features** for architectural purity — extend, reuse, wrap.

---

## 5. Proposed Architecture

New **planning pipeline** as an application-layer orchestrator (`PlanTripPipeline`) that composes existing services — LLM only for reasoning steps, deterministic services for enforcement:
```
extractConstraints (LLM+zod) → ConstraintModel
  → generateItinerary (LLM+zod, constraint-aware prompt)
  → enrichPlaces (ES/pgvector: coords, hours)
  → optimizeRoute (RouteOptimizer)
  → validate (ItineraryValidationService) ──valid──> score (ScoringService) → return
        └─invalid─> repair (RepairService: reorder→reschedule→replace→densify→regen-day→regen-all)
                       → re-validate (bounded retries, e.g. 3) → best-effort + violations surfaced
```
- **Constraint/validation/scoring/repair = pure deterministic services** (unit-testable, no LLM).
- **AI orchestration** stays in `GeminiService` + pipeline; **business rules never live in React**.
- Agent gains deterministic tools (`validateItinerary`, `scoreItinerary`, `getOpeningHours`) so the agent path and the pipeline path share the same enforcement.
- **Events** (weather/closure/etc.) flow: RabbitMQ → `ImpactAnalysis` → pipeline repair → **proposal** persisted → WS notify → user approve → apply → new `ItineraryVersion`.

---

## 6. Database Changes (all additive / backward-compatible)

- **New `TravelPreference`** (userId unique) — style, interests[], walkingTolerance, wakeTime, intensity, foodRestrictions[], transportPref, hotelPref, budgetStyle.
- **New `PreferenceEvent`** (userId, placeId?, destinationId?, type: like|dislike|save|not_interested|avoid, createdAt).
- **New `Expense`** (tripId, category, amountEstimated?, amountActual?, currency, note, spentAt).
- **New `ItineraryProposal`** (tripId, status: pending|approved|rejected, reason, diff Json, impact Json, createdBy: weather|assistant|agent|repair, createdAt) — backs propose→approve→apply.
- **`Trip` additive**: `currency String @default("VND")`, `constraints Json?` (last ConstraintModel), `preferenceSnapshot Json?`.
- **Multi-city (F4) — backward-compatible**: keep `Itinerary.day/date/items`; add `Itinerary.cityId String?` + new **`TripCity`** (tripId, name, slug?, order, nights, arriveDate, departDate, lat, lng). Single-city trips simply have one `TripCity` (or none → legacy path). No column dropped; existing reads keep working.
- **Data-freshness**: store external snapshots as JSON envelopes `{value, source, fetchedAt, expiresAt, status}` inside existing Json columns (no new table needed initially).

Migrations are additive (`prisma migrate dev`); no destructive change. Existing rows remain valid (new columns nullable/defaulted).

---

## 7. API Changes (additive; existing contracts unchanged)

- `POST /ai/constraints/extract` — free text → `ConstraintModel`.
- `POST /ai/itinerary/validate` — `{days, constraints, cities?}` → structured violations.
- `POST /ai/itinerary/score` — `{days, constraints}` → score dimensions.
- `POST /ai/itinerary/plan` — **full pipeline** (extract→generate→optimize→validate→repair→score) → `{days, cities, validation, score, explanation}`. (Existing `/ai/generate-itinerary` kept as-is; internally may delegate to pipeline behind a flag.)
- `GET/PUT /users/me/preferences`; `POST /preferences/events`.
- `GET /trips/:id/proposals`, `POST /trips/:id/proposals/:pid/approve|reject` (approve → apply + new version).
- `GET/POST /trips/:id/expenses`, `GET /trips/:id/expenses/summary`.
- `POST /ai/currency/convert` (promote currency beyond agent tool) — with rate timestamp + live/est flag.
- **Idempotency**: accept `Idempotency-Key` header on trip-create, save-itinerary, plan/agent (Redis-backed).
- Existing endpoints stay 100% compatible; new response fields are additive.

---

## 8. AI Agent / Tool Changes

- Add deterministic tools to `RunAgentUseCase`: `validateItinerary`, `scoreItinerary`, `getOpeningHours`, `searchTransport` (F5), `getPlaceDetails`, `checkAvailability` (F6, flagged/estimated).
- Every tool gets: **zod input+output schema, timeout, retry (transient only), error envelope, per-tool metrics/span, rate-limit**.
- Agent system prompt hardened: external/tool data is **untrusted**; the agent may not perform side-effectful ops directly — writes go through permissioned tools that re-check ownership.
- Tool execution timeline (status: running|completed|failed|retried) streamed via WS for the UI (F9), never exposing prompts/keys/CoT.

---

## 9. Frontend Changes

- **Constraint form**: structured inputs (walking/day, wake time, intensity, must-visit/avoid, dietary) feeding the pipeline; keep the current simple form as the basic mode.
- **Generation UX**: replace 60s spinner with **staged progress** (Searching → Planning → Optimizing → Validating → Finalizing) driven by WS/job status; allow cancel.
- **Validation panel**: show violations per day (error/warn) with fixes.
- **Score card**: per-dimension bars + "removing X improves route +11, −48min".
- **Proposal diff UI**: Before/After + Why + impact (+20min / −1.2km / +100K) + [Apply]/[Keep]/[Try another]; unify weather/assistant/agent/repair through this.
- **Multi-city view**: city tabs + inter-city legs.
- **Explainability + tool timeline**; **expense tracker** (estimated vs actual); **preference profile** page.
- Keep business logic in hooks/services, not components.

---

## 10. Worker / Event Changes

- Extend Go worker events beyond weather: destination/restaurant/hotel closure or unavailability, transport delay (where data exists) → publish `impact.*` to RabbitMQ.
- New API consumer `ImpactConsumer`: for active/ongoing trips, run impact analysis → pipeline repair → create `ItineraryProposal` → WS notify (never auto-apply by default).
- Embedding/crawl workers reused; add opening-hours enrichment job (source or curated data) to populate `Place.openingHours`.

---

## 11. External Integrations Required

- **Have (keyless, keep)**: Open-Meteo (weather), open.er-api.com (currency), OSRM optional for real road time.
- **Needed for full F5/F6** (need keys / may be mocked with `status:"estimated"`): Google Places / Foursquare (opening hours, details, availability), a hotel provider (Booking/Amadeus/makcorps for prices — note: makcorps free needs JWT, no coords), flight/train/bus (Amadeus / 12Go / Skyscanner affiliate deep-links).
- **Principle**: never invent live prices/availability. Everything external carries the freshness envelope and is labeled **Recommended** vs **Currently available**; booking via **deep-link** (no payment) for MVP.

---

## 12. Risks

- **Multi-city model (F4)** is the biggest schema/logic risk → mitigate with additive `TripCity` + `cityId?`, feature-flagged planner, legacy single-city path preserved.
- **Repair loop (F3)** cost/latency/looping → hard cap iterations, cache tool calls, budget guard, fall back to best-effort with surfaced violations.
- **LLM structured-output drift** → zod + one repair-parse + deterministic fallback.
- **External data reliability/legal** → estimated flags, TTLs, provider ToS for deep-links.
- **Prompt injection via travel data** → treat as untrusted, strip/escape, no tool auto-exec, ownership re-checks.
- **Cost blow-up** → token/cost metrics + per-user rate limits already partly in place; extend.
- **Backward compatibility** → additive-only migrations, keep existing endpoints, feature flags.

---

## 13. Estimated Implementation Complexity

| Item | Complexity | Notes |
|---|---|---|
| R1 structured output | S–M | zod schemas + safe parse |
| F1 constraint engine | M | extractor + model + tests |
| F2 validation engine | M–L | most rules deterministic; hours data needed |
| F3 repair pipeline | L | orchestration + bounded retries |
| F4 multi-city | L | schema + planner + UI |
| F5 transport | M | modes + inter-city legs |
| F6 availability/booking | M–L | provider-dependent |
| F7 preferences | S–M | CRUD + events |
| F8 adaptive re-plan | L | events + proposal flow |
| F9 explainability | S | derive from tool outputs |
| F10 scoring | S–M | formulas + tests |
| F11 currency-on-trip | S | field + timestamp |
| F12 expenses | S–M | model + UI |
| R3 idempotency | S | Redis keys |
| R4 cost metrics | S–M | interceptor + span attrs |

S≈hours, M≈1–2 days, L≈3–5 days (single engineer, incl. tests).

---

## 14. Recommended Implementation Order

**P0 (must be stable before any P1/P2):**
1. **R1** — Structured AI Output (foundation for trust).
2. **F1** — Constraint Engine (extract → model).
3. **F2** — Validation Engine (+ opening-hours enrichment for `Place`).
4. **Minimum Data Freshness** — `{source, fetchedAt, status}` envelope on external data.
5. **F3** — AI Repair → wire `POST /ai/itinerary/plan` full pipeline.
6. **F4** — Multi-city Foundation (additive schema + planner + minimal UI).
7. **R2** AI fallback + **R3** idempotency + **R6** injection hardening (harden the new hot paths).

**P1:**
8. **F5** transportation + **F7** preferences.
9. **F8** adaptive re-plan (event → proposal → approve → version) + **F9** explainability + **F10** scoring (after validation).
10. **F11** currency-on-trip + **R4** AI cost metrics + **R5** advanced freshness.
11. **F6** availability/booking links.

**P2:** 12. **F12** expense tracking → advanced personalization → payment (only if the business needs it).

Each step: explain change → backend + unit tests → frontend → E2E/BC check → summary. **P0 (steps 1–7) must be stable before P1/P2**, and no step may break backward compatibility or take the product down when an external/LLM dependency is unavailable.

---

### Suggested first increment (once approved)
**R1 + F1 + F2 (+ Minimum Data Freshness)** — the "validated planning core": zod-validated AI output, constraint extraction, and deterministic validation with structured violations, plus the freshness envelope on any external data used. All additive, no breaking changes, fully unit-testable, and immediately visible in the UI (validation panel) without touching existing endpoints. **F10 Scoring follows right after validation** as the first P1 quick win.
