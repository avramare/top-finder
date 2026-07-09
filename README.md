# TopoFinder

Search, preview, and download historical USGS topographic maps for any
location in the United States. Express backend + Leaflet frontend.

## Quick start

Requires Node.js 18+.

    npm install
    npm start

Open http://localhost:3000, then search a place or click the map.

## API

All responses: `{ success, data, error }`.

| Route | Params | Description |
|-------|--------|-------------|
| `GET /api/health` | — | Uptime check |
| `GET /api/geocode` | `q` (place name) | Top 5 place matches via Nominatim |
| `GET /api/maps` | `lat`+`lon` or `bbox=w,s,e,n`; optional `offset`, `max` | Historical topo maps via USGS TNM Access API |

## Tests

    npm test
    node --test --experimental-test-coverage test/

## Data sources

- [USGS TNM Access API](https://tnmaccess.nationalmap.gov/) — map catalog & downloads
- [Nominatim](https://nominatim.org/) — geocoding (please respect usage policy)
- OpenStreetMap tiles — basemap

## License

MIT
