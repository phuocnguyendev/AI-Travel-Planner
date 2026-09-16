# Places Crawler Providers (real data, switchable)

The Go worker crawls **real** places (attractions / restaurants / hotels) for each
destination. The provider is switchable via `PLACES_PROVIDER`.

| Provider | Free? | Card? | Key? | Notes |
|----------|-------|-------|------|-------|
| **osm** (default) | ✅ 100% | ❌ | ❌ | OpenStreetMap Overpass + Nominatim geocode. Keyless, real data. |
| **geoapify** | ✅ free tier (3k/day) | ❌ | ✅ email | Geoapify Places + geocode. |
| **google** | $200 credit/mo | ✅ billing | ✅ | Google Places Text Search (richest data + ratings). |

## Switch
```bash
# apps/worker/.env
PLACES_PROVIDER=osm            # default — no key needed
# PLACES_PROVIDER=geoapify
# GEOAPIFY_API_KEY=xxxx        # get free at https://myprojects.geoapify.com
# PLACES_PROVIDER=google       # uses GOOGLE_API_KEY (Places API enabled + billing)
```
If a key-based provider is selected without its key, the worker **falls back to OSM**
automatically (never fabricates data).

## How it works
1. Resolve the destination name → coordinates (Nominatim for osm; Geoapify geocode
   for geoapify; text query for google).
2. Fetch POIs around it in 3 categories → `attraction` / `restaurant` / `hotel`
   with real name + lat/lng (+ rating/reviews where the provider has them; OSM has none).
3. Upsert into `Place` (skips entries without coordinates).

## Rate limits / etiquette
- OSM Overpass & Nominatim are shared free services — the worker sends a descriptive
  `User-Agent`, caps results per category, and crawls on a schedule (not hammering).
- Files: `apps/worker/crawler/providers.go`, `osm_provider.go`, `geoapify_provider.go`,
  `google_provider.go`, `crawler.go`.
