# Phase 12 — Tests + CI/CD

## Tests
**API (Jest + ts-jest)** — `cd apps/api && yarn test`
- `route-optimizer.service.spec.ts` — permutation validity, non-negative distances, walking > driving time, single point, over-packed detection.
- `check-budget.use-case.spec.ts` — over/under budget, group-size multiply, per-day breakdown.
- `plan-budget.use-case.spec.ts` — heuristic split sums to total; AI-failure fallback.
- Config: `jest.config.js` + `tsconfig.spec.json` (isolated from the build tsconfig).

**Worker (Go)** — `cd apps/worker && go test ./...`
- `embeddings_test.go` — mock embedding dims (768) / range / empty text / vector literal.
- `crawler_test.go` — sanitizeID determinism, average rating.

Currently **10 API tests + 6 Go tests**, all passing. Pure/business logic is
covered without needing a DB or external services.

## CI (`.github/workflows/ci.yml`)
Three parallel jobs on push to `main` and every PR:
- **api**: yarn install → `prisma generate` → `nest build` → `jest --ci`
- **web**: yarn install → `tsc --noEmit` → `next build`
- **worker**: `go build` → `go vet` → `go test`

## Note
Removed the invalid `ignoreDeprecations: "6.0"` from `apps/api/tsconfig.json`
(TS5103) so `nest build` and CI compile cleanly. The remaining type resolution
for `Prisma.sql`/`$queryRaw` comes from `prisma generate`, which CI runs first.

## Next
- Add e2e tests (`@nestjs/testing` + supertest) against a test Postgres.
- Web component tests (Testing Library) and coverage gates.
