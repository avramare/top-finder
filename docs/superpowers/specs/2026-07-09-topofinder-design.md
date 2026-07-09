# TopoFinder — Design Spec

**Date:** 2026-07-09
**Status:** Approved (brainstorming phase)

## Purpose

A small self-contained web app to search, preview, and download historical USGS
topographic maps for any location in the United States. Node.js/Express backend
with a Leaflet-based frontend. Side project inspired by the TopoExplorer repo
(Esri's Historical Topographic Map Explorer), but built independently with no
Esri dependencies.

## Goals

- Search historic topo maps by place name or by clicking a point on a map
- Show results with thumbnail, name, year, scale, and state
- Show each result's geographic footprint on the map
- Filter results by year
- Download the original GeoPDF via direct USGS link

## Non-Goals (v1)

- No user accounts, saved maps, or portal integration
- No database or persistent storage (in-memory cache only)
- No overlaying of georeferenced map imagery on the basemap (Esri-style)
- No bulk download / batching

## Data Sources

| Source | Use | Auth |
|--------|-----|------|
| USGS TNM Access API (`https://tnmaccess.nationalmap.gov/api/v1/products`) | Search historical topo maps by bbox/point; dataset: "Historical Topographic Maps" | None |
| Nominatim (`https://nominatim.openstreetmap.org/search`) | Geocode place names to coordinates | None (requires User-Agent header, 1 req/s rate limit) |
| OpenStreetMap tiles | Leaflet basemap | None |

## Architecture

```
D:\TopoFinder
├── server.js              # Express app entry
├── src/
│   ├── routes/
│   │   └── api.js         # /api/* route definitions
│   ├── services/
│   │   ├── tnm.js         # TNM Access API client + response normalizer
│   │   └── geocode.js     # Nominatim client
│   ├── lib/
│   │   ├── cache.js       # In-memory TTL cache
│   │   └── validate.js    # Input validators (bbox, query, year)
│   └── config.js          # Ports, URLs, cache TTLs, limits
├── public/
│   ├── index.html
│   ├── css/app.css
│   └── js/app.js          # Leaflet map + sidebar UI
├── test/
│   ├── unit/              # normalizer, validators, cache
│   └── integration/       # supertest route tests, upstream mocked
└── docs/superpowers/specs/
```

Stack: Node.js (LTS), Express, plain JavaScript. Leaflet loaded in the browser.
Test runner: Node built-in `node:test` + supertest. No build step.

## API

All responses use the envelope: `{ success: boolean, data: ... | null, error: string | null }`.

### `GET /api/geocode?q=<place>`
- Validates: `q` non-empty, ≤ 200 chars
- Proxies Nominatim, returns top matches: `[{ name, lat, lon }]` (max 5)
- Cache TTL: 24 h

### `GET /api/maps?lat=<n>&lon=<n>` or `GET /api/maps?bbox=<w,s,e,n>`
- Validates: coordinates in valid ranges; bbox area capped (reject > 4° × 4°)
- Queries TNM Access API for Historical Topographic Maps at that location
- Returns normalized list, newest first:
  ```json
  { "id": "", "title": "", "year": 0, "scale": 0, "state": "", "thumbnailUrl": "", "downloadUrl": "", "sizeBytes": 0, "bbox": [0, 0, 0, 0] }
  ```
- Pagination: `offset`/`max` passthrough (default max 50)
- Cache TTL: 1 h

### `GET /api/health`
- Returns `{ success: true, data: { uptime } }`

## Frontend (Leaflet UI)

- Full-screen Leaflet map, OSM tiles, centered on continental US
- Search box (top left): place name → `/api/geocode` → pick result → map flies there and triggers map search
- Click anywhere on map → `/api/maps?lat&lon` → sidebar fills with results
- Sidebar (right): result cards with thumbnail, title, year, scale, state, download button
- Hover a card → its `bbox` footprint drawn as rectangle on map; click card → zoom to footprint
- Year range filter (two number inputs) filters loaded results client-side
- Loading spinner during fetches; error toast on failure

## Error Handling

- All upstream calls wrapped: timeout (10 s), non-2xx → `502` with envelope error
- Validation failures → `400` with specific message
- Unknown routes → `404` envelope
- Global Express error handler; no stack traces leaked to clients
- Server logs errors with context (route, params, upstream status)

## Security

- Input validation on every query param (see per-route rules)
- Geocode/search params URL-encoded before upstream calls (no injection into URLs)
- `helmet` for standard headers
- Rate limiting on `/api/*` (60 req/min/IP) — protects Nominatim usage policy too
- No secrets required; no auth surface in v1

## Testing

- Unit: TNM normalizer (fixture JSON → normalized shape), validators (bbox edge cases, bad input), TTL cache expiry
- Integration: supertest against Express app with `tnm.js`/`geocode.js` mocked — happy path, validation errors, upstream failure → 502
- Target: 80%+ coverage on `src/`

## Milestones

1. Scaffold: Express serving static + `/api/health`, tests green
2. TNM service + normalizer + `/api/maps` with cache
3. Geocode service + `/api/geocode`
4. Leaflet UI: map, click-to-search, sidebar results
5. Search box, footprints, year filter, polish
