# TopoFinder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Node.js/Express web app to search, preview, and download historical USGS topographic maps via a Leaflet UI.

**Architecture:** Express serves a static Leaflet frontend plus three JSON API routes (`/api/health`, `/api/maps`, `/api/geocode`). Routes proxy the free USGS TNM Access API and Nominatim, normalize responses, and cache them in an in-memory TTL cache. Services are injected into the router factory so integration tests mock upstreams.

**Tech Stack:** Node.js 18+ (global `fetch`, `node:test` runner), Express 4, helmet, express-rate-limit, supertest (dev). Leaflet + OSM tiles in the browser via CDN. No build step, plain JavaScript, CommonJS.

## Global Constraints

- Project root: `D:\TopoFinder` (already a git repo; spec committed)
- Node 18+ required (global `fetch`); test runner is built-in `node --test`
- All API responses use envelope `{ success, data, error }`
- No secrets, no database; in-memory cache only
- Upstream timeout 10 s; upstream failure → HTTP 502; validation failure → HTTP 400
- Nominatim requires a descriptive `User-Agent` header on every request
- Rate limit `/api/*`: 60 requests/min/IP
- Bbox queries rejected if larger than 4° × 4°
- Commit messages: conventional commits (`feat:`, `test:`, `docs:`, `chore:`)

---

### Task 1: Scaffold — Express app, config, health route

**Files:**
- Create: `package.json`
- Create: `src/config.js`
- Create: `src/app.js`
- Create: `server.js`
- Create: `.gitignore`
- Test: `test/integration/health.test.js`

**Interfaces:**
- Produces: `createApp({ tnm, geocode } = {})` exported from `src/app.js` — returns an Express app. Later tasks add routes inside it and pass mock services in tests.
- Produces: `src/config.js` exports the config object shown below; later tasks read `config.upstreamTimeoutMs`, `config.cacheTtl`, `config.maxBboxDegrees`, `config.defaultMax`, `config.tnmBaseUrl`, `config.nominatimUrl`, `config.userAgent`.

- [ ] **Step 1: Create package.json and install dependencies**

```json
{
  "name": "topofinder",
  "version": "0.1.0",
  "description": "Search, preview, and download historical USGS topographic maps",
  "main": "server.js",
  "scripts": {
    "start": "node server.js",
    "test": "node --test test/"
  },
  "license": "MIT"
}
```

Run: `cd /d/TopoFinder && npm install express helmet express-rate-limit && npm install -D supertest`
Expected: `node_modules/` created, deps added to package.json.

- [ ] **Step 2: Create .gitignore**

```
node_modules/
.env
```

- [ ] **Step 3: Create src/config.js**

```js
const config = {
	port: Number(process.env.PORT) || 3000,
	tnmBaseUrl: 'https://tnmaccess.nationalmap.gov/api/v1/products',
	nominatimUrl: 'https://nominatim.openstreetmap.org/search',
	userAgent: 'TopoFinder/0.1 (personal side project)',
	upstreamTimeoutMs: 10_000,
	cacheTtl: {
		geocodeMs: 24 * 60 * 60 * 1000,
		mapsMs: 60 * 60 * 1000,
	},
	rateLimit: { windowMs: 60_000, max: 60 },
	maxBboxDegrees: 4,
	defaultMax: 50,
	maxQueryLength: 200,
};

module.exports = config;
```

- [ ] **Step 4: Write the failing integration test**

`test/integration/health.test.js`:

```js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { createApp } = require('../../src/app');

test('GET /api/health returns success envelope with uptime', async () => {
	const app = createApp();
	const res = await request(app).get('/api/health');
	assert.equal(res.status, 200);
	assert.equal(res.body.success, true);
	assert.equal(typeof res.body.data.uptime, 'number');
	assert.equal(res.body.error, null);
});

test('unknown route returns 404 envelope', async () => {
	const app = createApp();
	const res = await request(app).get('/api/nope');
	assert.equal(res.status, 404);
	assert.equal(res.body.success, false);
	assert.equal(typeof res.body.error, 'string');
});
```

- [ ] **Step 5: Run test to verify it fails**

Run: `cd /d/TopoFinder && npm test`
Expected: FAIL — `Cannot find module '../../src/app'`

- [ ] **Step 6: Create src/app.js**

```js
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('node:path');
const config = require('./config');

function createApp() {
	const app = express();

	app.use(
		helmet({
			contentSecurityPolicy: {
				directives: {
					defaultSrc: ["'self'"],
					scriptSrc: ["'self'", 'https://unpkg.com'],
					styleSrc: ["'self'", "'unsafe-inline'", 'https://unpkg.com'],
					imgSrc: ["'self'", 'data:', 'https:'],
					connectSrc: ["'self'"],
				},
			},
			crossOriginEmbedderPolicy: false,
		})
	);

	app.use(
		'/api',
		rateLimit({
			windowMs: config.rateLimit.windowMs,
			max: config.rateLimit.max,
			standardHeaders: true,
			legacyHeaders: false,
		})
	);

	app.get('/api/health', (req, res) => {
		res.json({ success: true, data: { uptime: process.uptime() }, error: null });
	});

	app.use(express.static(path.join(__dirname, '..', 'public')));

	app.use((req, res) => {
		res.status(404).json({ success: false, data: null, error: 'Not found' });
	});

	// eslint-disable-next-line no-unused-vars
	app.use((err, req, res, next) => {
		console.error('[error]', req.method, req.originalUrl, err.message);
		res.status(500).json({ success: false, data: null, error: 'Internal server error' });
	});

	return app;
}

module.exports = { createApp };
```

- [ ] **Step 7: Create server.js**

```js
const { createApp } = require('./src/app');
const config = require('./src/config');

const app = createApp();
app.listen(config.port, () => {
	console.log(`TopoFinder listening on http://localhost:${config.port}`);
});
```

- [ ] **Step 8: Run tests to verify they pass**

Run: `cd /d/TopoFinder && npm test`
Expected: PASS — 2 tests pass.

- [ ] **Step 9: Commit**

```bash
git add package.json package-lock.json .gitignore src/config.js src/app.js server.js test/
git commit -m "feat: scaffold Express app with health route, helmet, rate limiting"
```

---

### Task 2: In-memory TTL cache

**Files:**
- Create: `src/lib/cache.js`
- Test: `test/unit/cache.test.js`

**Interfaces:**
- Produces: `createCache()` from `src/lib/cache.js` — returns `{ get(key), set(key, value, ttlMs) }`. `get` returns the stored value, or `undefined` if missing or expired. Later tasks (5, 6) call this inside route handlers.

- [ ] **Step 1: Write the failing test**

`test/unit/cache.test.js`:

```js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createCache } = require('../../src/lib/cache');

test('returns stored value before TTL expires', () => {
	const cache = createCache();
	cache.set('k', { a: 1 }, 1000);
	assert.deepEqual(cache.get('k'), { a: 1 });
});

test('returns undefined for missing key', () => {
	const cache = createCache();
	assert.equal(cache.get('missing'), undefined);
});

test('returns undefined after TTL expires', async () => {
	const cache = createCache();
	cache.set('k', 'v', 10);
	await new Promise((r) => setTimeout(r, 25));
	assert.equal(cache.get('k'), undefined);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd /d/TopoFinder && node --test test/unit/cache.test.js`
Expected: FAIL — `Cannot find module '../../src/lib/cache'`

- [ ] **Step 3: Implement src/lib/cache.js**

```js
function createCache() {
	const store = new Map();

	function get(key) {
		const entry = store.get(key);
		if (!entry) return undefined;
		if (Date.now() > entry.expiresAt) {
			store.delete(key);
			return undefined;
		}
		return entry.value;
	}

	function set(key, value, ttlMs) {
		store.set(key, { value, expiresAt: Date.now() + ttlMs });
	}

	return { get, set };
}

module.exports = { createCache };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd /d/TopoFinder && node --test test/unit/cache.test.js`
Expected: PASS — 3 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/lib/cache.js test/unit/cache.test.js
git commit -m "feat: add in-memory TTL cache"
```

---

### Task 3: Input validators

**Files:**
- Create: `src/lib/validate.js`
- Test: `test/unit/validate.test.js`

**Interfaces:**
- Consumes: `config.maxBboxDegrees`, `config.maxQueryLength`, `config.defaultMax` from `src/config.js`.
- Produces (all return `{ ok: true, value }` or `{ ok: false, error }`):
  - `parseQuery(q)` → `value` is trimmed string
  - `parsePoint(lat, lon)` → `value` is `{ lat: number, lon: number }`
  - `parseBbox(bbox)` → input `"w,s,e,n"` string → `value` is `[w, s, e, n]` numbers
  - `parsePagination(offset, max)` → `value` is `{ offset: number, max: number }` (defaults `0` / `config.defaultMax`, `max` capped at 100)

- [ ] **Step 1: Write the failing test**

`test/unit/validate.test.js`:

```js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseQuery, parsePoint, parseBbox, parsePagination } = require('../../src/lib/validate');

test('parseQuery accepts normal place name', () => {
	assert.deepEqual(parseQuery('  Denver, CO '), { ok: true, value: 'Denver, CO' });
});

test('parseQuery rejects empty and missing', () => {
	assert.equal(parseQuery('').ok, false);
	assert.equal(parseQuery(undefined).ok, false);
	assert.equal(parseQuery('   ').ok, false);
});

test('parseQuery rejects over 200 chars', () => {
	assert.equal(parseQuery('x'.repeat(201)).ok, false);
});

test('parsePoint accepts valid coordinates', () => {
	assert.deepEqual(parsePoint('39.7', '-104.9'), { ok: true, value: { lat: 39.7, lon: -104.9 } });
});

test('parsePoint rejects out-of-range and non-numeric', () => {
	assert.equal(parsePoint('91', '0').ok, false);
	assert.equal(parsePoint('0', '181').ok, false);
	assert.equal(parsePoint('abc', '0').ok, false);
	assert.equal(parsePoint(undefined, undefined).ok, false);
});

test('parseBbox accepts valid w,s,e,n', () => {
	assert.deepEqual(parseBbox('-105,39,-104,40'), { ok: true, value: [-105, 39, -104, 40] });
});

test('parseBbox rejects malformed input', () => {
	assert.equal(parseBbox('1,2,3').ok, false);
	assert.equal(parseBbox('a,b,c,d').ok, false);
	assert.equal(parseBbox(undefined).ok, false);
});

test('parseBbox rejects inverted bounds', () => {
	assert.equal(parseBbox('-104,40,-105,39').ok, false);
});

test('parseBbox rejects area larger than 4x4 degrees', () => {
	assert.equal(parseBbox('-110,35,-105.5,40').ok, false);
	assert.equal(parseBbox('-110,35,-115,40').ok, false);
});

test('parsePagination applies defaults and caps max at 100', () => {
	assert.deepEqual(parsePagination(undefined, undefined), { ok: true, value: { offset: 0, max: 50 } });
	assert.deepEqual(parsePagination('10', '500'), { ok: true, value: { offset: 10, max: 100 } });
});

test('parsePagination rejects negative or non-numeric', () => {
	assert.equal(parsePagination('-1', '10').ok, false);
	assert.equal(parsePagination('x', '10').ok, false);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd /d/TopoFinder && node --test test/unit/validate.test.js`
Expected: FAIL — `Cannot find module '../../src/lib/validate'`

- [ ] **Step 3: Implement src/lib/validate.js**

```js
const config = require('../config');

function fail(error) {
	return { ok: false, error };
}

function parseQuery(q) {
	if (typeof q !== 'string') return fail('q is required');
	const trimmed = q.trim();
	if (trimmed.length === 0) return fail('q must not be empty');
	if (trimmed.length > config.maxQueryLength) {
		return fail(`q must be at most ${config.maxQueryLength} characters`);
	}
	return { ok: true, value: trimmed };
}

function toNumber(raw) {
	if (raw === undefined || raw === null || raw === '') return NaN;
	return Number(raw);
}

function parsePoint(latRaw, lonRaw) {
	const lat = toNumber(latRaw);
	const lon = toNumber(lonRaw);
	if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
		return fail('lat and lon must be numbers');
	}
	if (lat < -90 || lat > 90) return fail('lat must be between -90 and 90');
	if (lon < -180 || lon > 180) return fail('lon must be between -180 and 180');
	return { ok: true, value: { lat, lon } };
}

function parseBbox(raw) {
	if (typeof raw !== 'string') return fail('bbox is required');
	const parts = raw.split(',').map(toNumber);
	if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
		return fail('bbox must be four numbers: w,s,e,n');
	}
	const [w, s, e, n] = parts;
	if (w < -180 || e > 180 || s < -90 || n > 90) return fail('bbox out of range');
	if (w >= e || s >= n) return fail('bbox bounds are inverted');
	if (e - w > config.maxBboxDegrees || n - s > config.maxBboxDegrees) {
		return fail(`bbox must be at most ${config.maxBboxDegrees}x${config.maxBboxDegrees} degrees`);
	}
	return { ok: true, value: [w, s, e, n] };
}

function parsePagination(offsetRaw, maxRaw) {
	const offset = offsetRaw === undefined ? 0 : toNumber(offsetRaw);
	const max = maxRaw === undefined ? config.defaultMax : toNumber(maxRaw);
	if (!Number.isInteger(offset) || offset < 0) return fail('offset must be a non-negative integer');
	if (!Number.isInteger(max) || max < 1) return fail('max must be a positive integer');
	return { ok: true, value: { offset, max: Math.min(max, 100) } };
}

module.exports = { parseQuery, parsePoint, parseBbox, parsePagination };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd /d/TopoFinder && node --test test/unit/validate.test.js`
Expected: PASS — all validator tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/lib/validate.js test/unit/validate.test.js
git commit -m "feat: add query, point, bbox, and pagination validators"
```

---

### Task 4: TNM service — normalizer and client

**Files:**
- Create: `src/services/tnm.js`
- Create: `test/fixtures/tnm-response.json`
- Test: `test/unit/tnm.test.js`

**Interfaces:**
- Consumes: `config.tnmBaseUrl`, `config.userAgent`, `config.upstreamTimeoutMs`.
- Produces:
  - `normalizeTnmItem(item)` → `{ id, title, year, scale, state, thumbnailUrl, downloadUrl, sizeBytes, bbox: [w, s, e, n] }` (missing fields → `null`; `bbox` → `null` if absent)
  - `searchMaps({ bbox, offset, max })` → async, returns `{ total: number, items: [normalized] }`. `bbox` is `[w, s, e, n]` numbers. Throws `UpstreamError` (exported) on timeout/non-2xx.
  - Task 5 injects an object with this `searchMaps` signature as the `tnm` service.

- [ ] **Step 1: Create the fixture**

`test/fixtures/tnm-response.json` (trimmed real-shaped TNM response):

```json
{
	"total": 2,
	"items": [
		{
			"sourceId": "5d4a4a94e4b01d82ce8dc0ce",
			"title": "Denver West, CO (1965, 24000-Scale)",
			"publicationDate": "1965-01-01",
			"scale": 24000,
			"placeName": "Colorado",
			"previewGraphicURL": "https://prd-tnm.s3.amazonaws.com/thumb/denver-west.jpg",
			"downloadURL": "https://prd-tnm.s3.amazonaws.com/StagedProducts/Maps/HistoricalTopo/PDF/CO/CO_Denver_West_1965.pdf",
			"sizeInBytes": 21474836,
			"boundingBox": { "minX": -105.25, "minY": 39.625, "maxX": -105.125, "maxY": 39.75 }
		},
		{
			"sourceId": "5d4a4a94e4b01d82ce8dc0cf",
			"title": "Denver, CO (1890)",
			"publicationDate": null,
			"scale": null,
			"placeName": null,
			"previewGraphicURL": null,
			"downloadURL": "https://prd-tnm.s3.amazonaws.com/StagedProducts/Maps/HistoricalTopo/PDF/CO/CO_Denver_1890.pdf",
			"sizeInBytes": null,
			"boundingBox": null
		}
	]
}
```

- [ ] **Step 2: Write the failing test**

`test/unit/tnm.test.js`:

```js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fixture = require('../fixtures/tnm-response.json');
const { normalizeTnmItem } = require('../../src/services/tnm');

test('normalizes a complete TNM item', () => {
	const result = normalizeTnmItem(fixture.items[0]);
	assert.deepEqual(result, {
		id: '5d4a4a94e4b01d82ce8dc0ce',
		title: 'Denver West, CO (1965, 24000-Scale)',
		year: 1965,
		scale: 24000,
		state: 'Colorado',
		thumbnailUrl: 'https://prd-tnm.s3.amazonaws.com/thumb/denver-west.jpg',
		downloadUrl:
			'https://prd-tnm.s3.amazonaws.com/StagedProducts/Maps/HistoricalTopo/PDF/CO/CO_Denver_West_1965.pdf',
		sizeBytes: 21474836,
		bbox: [-105.25, 39.625, -105.125, 39.75],
	});
});

test('normalizes an item with missing fields to nulls', () => {
	const result = normalizeTnmItem(fixture.items[1]);
	assert.equal(result.year, null);
	assert.equal(result.scale, null);
	assert.equal(result.state, null);
	assert.equal(result.thumbnailUrl, null);
	assert.equal(result.sizeBytes, null);
	assert.equal(result.bbox, null);
	assert.equal(result.id, '5d4a4a94e4b01d82ce8dc0cf');
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd /d/TopoFinder && node --test test/unit/tnm.test.js`
Expected: FAIL — `Cannot find module '../../src/services/tnm'`

- [ ] **Step 4: Implement src/services/tnm.js**

```js
const config = require('../config');

class UpstreamError extends Error {
	constructor(message) {
		super(message);
		this.name = 'UpstreamError';
	}
}

function normalizeTnmItem(item) {
	const year =
		typeof item.publicationDate === 'string' && /^\d{4}/.test(item.publicationDate)
			? Number(item.publicationDate.slice(0, 4))
			: null;

	const bb = item.boundingBox;
	const bbox =
		bb && [bb.minX, bb.minY, bb.maxX, bb.maxY].every((n) => Number.isFinite(n))
			? [bb.minX, bb.minY, bb.maxX, bb.maxY]
			: null;

	return {
		id: item.sourceId ?? null,
		title: item.title ?? null,
		year,
		scale: Number.isFinite(item.scale) ? item.scale : null,
		state: item.placeName ?? null,
		thumbnailUrl: item.previewGraphicURL ?? null,
		downloadUrl: item.downloadURL ?? null,
		sizeBytes: Number.isFinite(item.sizeInBytes) ? item.sizeInBytes : null,
		bbox,
	};
}

async function searchMaps({ bbox, offset, max }) {
	const params = new URLSearchParams({
		datasets: 'Historical Topographic Maps',
		bbox: bbox.join(','),
		offset: String(offset),
		max: String(max),
		outputFormat: 'JSON',
	});

	let res;
	try {
		res = await fetch(`${config.tnmBaseUrl}?${params}`, {
			headers: { 'User-Agent': config.userAgent },
			signal: AbortSignal.timeout(config.upstreamTimeoutMs),
		});
	} catch (err) {
		throw new UpstreamError(`TNM request failed: ${err.message}`);
	}
	if (!res.ok) throw new UpstreamError(`TNM responded with ${res.status}`);

	const body = await res.json();
	const items = Array.isArray(body.items) ? body.items.map(normalizeTnmItem) : [];
	return { total: Number.isFinite(body.total) ? body.total : items.length, items };
}

module.exports = { normalizeTnmItem, searchMaps, UpstreamError };
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd /d/TopoFinder && node --test test/unit/tnm.test.js`
Expected: PASS — 2 tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/services/tnm.js test/fixtures/tnm-response.json test/unit/tnm.test.js
git commit -m "feat: add TNM Access API client and response normalizer"
```

---

### Task 5: /api/maps route

**Files:**
- Create: `src/routes/api.js`
- Modify: `src/app.js` (mount router, accept injected services)
- Test: `test/integration/maps.test.js`

**Interfaces:**
- Consumes: `parsePoint`, `parseBbox`, `parsePagination` from Task 3; `createCache` from Task 2; `searchMaps` + `UpstreamError` from Task 4.
- Produces: `createApiRouter({ tnm, geocode })` from `src/routes/api.js`. `createApp({ tnm, geocode } = {})` now passes services through (defaults to real services). Point queries are converted to a small bbox internally: `[lon - 0.05, lat - 0.05, lon + 0.05, lat + 0.05]`.

- [ ] **Step 1: Write the failing integration test**

`test/integration/maps.test.js`:

```js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { UpstreamError } = require('../../src/services/tnm');

const sampleItem = {
	id: 'abc',
	title: 'Denver West, CO (1965)',
	year: 1965,
	scale: 24000,
	state: 'Colorado',
	thumbnailUrl: 'https://example.com/t.jpg',
	downloadUrl: 'https://example.com/m.pdf',
	sizeBytes: 100,
	bbox: [-105.25, 39.625, -105.125, 39.75],
};

function mockTnm(result) {
	return {
		calls: [],
		async searchMaps(args) {
			this.calls.push(args);
			if (result instanceof Error) throw result;
			return result;
		},
	};
}

test('GET /api/maps with lat/lon returns normalized items', async () => {
	const tnm = mockTnm({ total: 1, items: [sampleItem] });
	const app = createApp({ tnm });
	const res = await request(app).get('/api/maps?lat=39.7&lon=-104.9');
	assert.equal(res.status, 200);
	assert.equal(res.body.success, true);
	assert.deepEqual(res.body.data.items, [sampleItem]);
	assert.deepEqual(tnm.calls[0].bbox, [-104.95, 39.65, -104.85, 39.75]);
});

test('GET /api/maps with bbox passes bbox through', async () => {
	const tnm = mockTnm({ total: 0, items: [] });
	const app = createApp({ tnm });
	const res = await request(app).get('/api/maps?bbox=-105,39,-104,40');
	assert.equal(res.status, 200);
	assert.deepEqual(tnm.calls[0].bbox, [-105, 39, -104, 40]);
});

test('GET /api/maps rejects missing params with 400', async () => {
	const app = createApp({ tnm: mockTnm({ total: 0, items: [] }) });
	const res = await request(app).get('/api/maps');
	assert.equal(res.status, 400);
	assert.equal(res.body.success, false);
});

test('GET /api/maps rejects oversized bbox with 400', async () => {
	const app = createApp({ tnm: mockTnm({ total: 0, items: [] }) });
	const res = await request(app).get('/api/maps?bbox=-110,30,-100,40');
	assert.equal(res.status, 400);
});

test('GET /api/maps returns 502 on upstream failure', async () => {
	const tnm = mockTnm(new UpstreamError('TNM responded with 500'));
	const app = createApp({ tnm });
	const res = await request(app).get('/api/maps?lat=39.7&lon=-104.9');
	assert.equal(res.status, 502);
	assert.equal(res.body.success, false);
});

test('GET /api/maps caches identical queries', async () => {
	const tnm = mockTnm({ total: 1, items: [sampleItem] });
	const app = createApp({ tnm });
	await request(app).get('/api/maps?lat=39.7&lon=-104.9');
	await request(app).get('/api/maps?lat=39.7&lon=-104.9');
	assert.equal(tnm.calls.length, 1);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd /d/TopoFinder && node --test test/integration/maps.test.js`
Expected: FAIL — 404s (route not mounted) and mock never called.

- [ ] **Step 3: Create src/routes/api.js**

```js
const express = require('express');
const config = require('../config');
const { createCache } = require('../lib/cache');
const { parsePoint, parseBbox, parsePagination, parseQuery } = require('../lib/validate');
const { UpstreamError } = require('../services/tnm');

const POINT_BUFFER_DEG = 0.05;

function sendError(res, status, message) {
	res.status(status).json({ success: false, data: null, error: message });
}

function createApiRouter({ tnm, geocode }) {
	const router = express.Router();
	const cache = createCache();

	router.get('/health', (req, res) => {
		res.json({ success: true, data: { uptime: process.uptime() }, error: null });
	});

	router.get('/maps', async (req, res) => {
		let bbox;
		if (req.query.bbox !== undefined) {
			const parsed = parseBbox(req.query.bbox);
			if (!parsed.ok) return sendError(res, 400, parsed.error);
			bbox = parsed.value;
		} else {
			const parsed = parsePoint(req.query.lat, req.query.lon);
			if (!parsed.ok) return sendError(res, 400, parsed.error);
			const { lat, lon } = parsed.value;
			bbox = [lon - POINT_BUFFER_DEG, lat - POINT_BUFFER_DEG, lon + POINT_BUFFER_DEG, lat + POINT_BUFFER_DEG];
		}

		const pagination = parsePagination(req.query.offset, req.query.max);
		if (!pagination.ok) return sendError(res, 400, pagination.error);
		const { offset, max } = pagination.value;

		const cacheKey = `maps:${bbox.join(',')}:${offset}:${max}`;
		const cached = cache.get(cacheKey);
		if (cached) return res.json({ success: true, data: cached, error: null });

		try {
			const data = await tnm.searchMaps({ bbox, offset, max });
			cache.set(cacheKey, data, config.cacheTtl.mapsMs);
			res.json({ success: true, data, error: null });
		} catch (err) {
			if (err instanceof UpstreamError) {
				console.error('[upstream]', req.originalUrl, err.message);
				return sendError(res, 502, 'Map catalog service is unavailable');
			}
			throw err;
		}
	});

	return router;
}

module.exports = { createApiRouter };
```

- [ ] **Step 4: Modify src/app.js to mount the router with injected services**

Replace the inline `/api/health` handler. Full updated `src/app.js`:

```js
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('node:path');
const config = require('./config');
const { createApiRouter } = require('./routes/api');
const tnmService = require('./services/tnm');

function createApp({ tnm = tnmService, geocode } = {}) {
	const app = express();

	app.use(
		helmet({
			contentSecurityPolicy: {
				directives: {
					defaultSrc: ["'self'"],
					scriptSrc: ["'self'", 'https://unpkg.com'],
					styleSrc: ["'self'", "'unsafe-inline'", 'https://unpkg.com'],
					imgSrc: ["'self'", 'data:', 'https:'],
					connectSrc: ["'self'"],
				},
			},
			crossOriginEmbedderPolicy: false,
		})
	);

	app.use(
		'/api',
		rateLimit({
			windowMs: config.rateLimit.windowMs,
			max: config.rateLimit.max,
			standardHeaders: true,
			legacyHeaders: false,
		})
	);

	app.use('/api', createApiRouter({ tnm, geocode }));

	app.use(express.static(path.join(__dirname, '..', 'public')));

	app.use((req, res) => {
		res.status(404).json({ success: false, data: null, error: 'Not found' });
	});

	// eslint-disable-next-line no-unused-vars
	app.use((err, req, res, next) => {
		console.error('[error]', req.method, req.originalUrl, err.message);
		res.status(500).json({ success: false, data: null, error: 'Internal server error' });
	});

	return app;
}

module.exports = { createApp };
```

- [ ] **Step 5: Run the full test suite**

Run: `cd /d/TopoFinder && npm test`
Expected: PASS — all tests including Task 1 health tests still pass.

- [ ] **Step 6: Commit**

```bash
git add src/routes/api.js src/app.js test/integration/maps.test.js
git commit -m "feat: add /api/maps route with caching, validation, and upstream error handling"
```

---

### Task 6: Geocode service and /api/geocode route

**Files:**
- Create: `src/services/geocode.js`
- Modify: `src/routes/api.js` (add route)
- Modify: `src/app.js` (default geocode service)
- Test: `test/integration/geocode.test.js`

**Interfaces:**
- Consumes: `parseQuery` from Task 3 (already imported in `src/routes/api.js`); `UpstreamError` from Task 4; cache from Task 2.
- Produces: `search(q)` from `src/services/geocode.js` — async, returns `[{ name: string, lat: number, lon: number }]` (max 5). Route `GET /api/geocode?q=` wraps it in the envelope.

- [ ] **Step 1: Write the failing integration test**

`test/integration/geocode.test.js`:

```js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { UpstreamError } = require('../../src/services/tnm');

function mockGeocode(result) {
	return {
		calls: [],
		async search(q) {
			this.calls.push(q);
			if (result instanceof Error) throw result;
			return result;
		},
	};
}

test('GET /api/geocode returns matches', async () => {
	const geocode = mockGeocode([{ name: 'Denver, Colorado, USA', lat: 39.74, lon: -104.99 }]);
	const app = createApp({ geocode });
	const res = await request(app).get('/api/geocode?q=Denver');
	assert.equal(res.status, 200);
	assert.equal(res.body.success, true);
	assert.deepEqual(res.body.data, [{ name: 'Denver, Colorado, USA', lat: 39.74, lon: -104.99 }]);
});

test('GET /api/geocode rejects missing q with 400', async () => {
	const app = createApp({ geocode: mockGeocode([]) });
	const res = await request(app).get('/api/geocode');
	assert.equal(res.status, 400);
});

test('GET /api/geocode rejects q over 200 chars with 400', async () => {
	const app = createApp({ geocode: mockGeocode([]) });
	const res = await request(app).get(`/api/geocode?q=${'x'.repeat(201)}`);
	assert.equal(res.status, 400);
});

test('GET /api/geocode returns 502 on upstream failure', async () => {
	const geocode = mockGeocode(new UpstreamError('Nominatim responded with 503'));
	const app = createApp({ geocode });
	const res = await request(app).get('/api/geocode?q=Denver');
	assert.equal(res.status, 502);
});

test('GET /api/geocode caches identical queries', async () => {
	const geocode = mockGeocode([]);
	const app = createApp({ geocode });
	await request(app).get('/api/geocode?q=Denver');
	await request(app).get('/api/geocode?q=Denver');
	assert.equal(geocode.calls.length, 1);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd /d/TopoFinder && node --test test/integration/geocode.test.js`
Expected: FAIL — 404 (route missing).

- [ ] **Step 3: Implement src/services/geocode.js**

```js
const config = require('../config');
const { UpstreamError } = require('./tnm');

async function search(q) {
	const params = new URLSearchParams({ q, format: 'json', limit: '5' });

	let res;
	try {
		res = await fetch(`${config.nominatimUrl}?${params}`, {
			headers: { 'User-Agent': config.userAgent },
			signal: AbortSignal.timeout(config.upstreamTimeoutMs),
		});
	} catch (err) {
		throw new UpstreamError(`Nominatim request failed: ${err.message}`);
	}
	if (!res.ok) throw new UpstreamError(`Nominatim responded with ${res.status}`);

	const body = await res.json();
	if (!Array.isArray(body)) return [];
	return body.map((hit) => ({
		name: hit.display_name,
		lat: Number(hit.lat),
		lon: Number(hit.lon),
	}));
}

module.exports = { search };
```

- [ ] **Step 4: Add the route to src/routes/api.js**

Insert after the `/maps` route, inside `createApiRouter`:

```js
	router.get('/geocode', async (req, res) => {
		const parsed = parseQuery(req.query.q);
		if (!parsed.ok) return sendError(res, 400, parsed.error);
		const q = parsed.value;

		const cacheKey = `geocode:${q.toLowerCase()}`;
		const cached = cache.get(cacheKey);
		if (cached) return res.json({ success: true, data: cached, error: null });

		try {
			const data = await geocode.search(q);
			cache.set(cacheKey, data, config.cacheTtl.geocodeMs);
			res.json({ success: true, data, error: null });
		} catch (err) {
			if (err instanceof UpstreamError) {
				console.error('[upstream]', req.originalUrl, err.message);
				return sendError(res, 502, 'Geocoding service is unavailable');
			}
			throw err;
		}
	});
```

- [ ] **Step 5: Set the default geocode service in src/app.js**

Add import and default:

```js
const geocodeService = require('./services/geocode');

function createApp({ tnm = tnmService, geocode = geocodeService } = {}) {
```

- [ ] **Step 6: Run the full test suite**

Run: `cd /d/TopoFinder && npm test`
Expected: PASS — all tests pass.

- [ ] **Step 7: Commit**

```bash
git add src/services/geocode.js src/routes/api.js src/app.js test/integration/geocode.test.js
git commit -m "feat: add Nominatim geocode service and /api/geocode route"
```

---

### Task 7: Leaflet frontend

**Files:**
- Create: `public/index.html`
- Create: `public/css/app.css`
- Create: `public/js/app.js`

**Interfaces:**
- Consumes: `GET /api/geocode?q=` → `{ success, data: [{ name, lat, lon }] }`; `GET /api/maps?lat&lon` → `{ success, data: { total, items: [{ id, title, year, scale, state, thumbnailUrl, downloadUrl, sizeBytes, bbox }] } }`.
- Produces: browser UI. No JS modules — one IIFE in `public/js/app.js`.

Frontend has no automated tests (per spec, coverage target applies to `src/`). Verification is manual (Step 4).

- [ ] **Step 1: Create public/index.html**

```html
<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="UTF-8" />
	<meta name="viewport" content="width=device-width, initial-scale=1.0" />
	<title>TopoFinder — Historical USGS Topo Maps</title>
	<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
	<link rel="stylesheet" href="/css/app.css" />
</head>
<body>
	<div id="map"></div>

	<div id="search-panel">
		<input id="search-input" type="text" placeholder="Search a place… (e.g. Denver, CO)" maxlength="200" autocomplete="off" />
		<ul id="search-results" hidden></ul>
	</div>

	<aside id="sidebar" hidden>
		<header id="sidebar-header">
			<h1>Maps here</h1>
			<div id="year-filter">
				<label>From <input id="year-min" type="number" min="1880" max="2010" /></label>
				<label>To <input id="year-max" type="number" min="1880" max="2010" /></label>
			</div>
			<p id="result-count"></p>
		</header>
		<ul id="results"></ul>
	</aside>

	<div id="spinner" hidden></div>
	<div id="toast" hidden></div>
	<p id="hint">Click anywhere on the map to find historical topo maps</p>

	<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
	<script src="/js/app.js"></script>
</body>
</html>
```

- [ ] **Step 2: Create public/css/app.css**

```css
* { box-sizing: border-box; margin: 0; }

html, body, #map { height: 100%; font-family: system-ui, sans-serif; }

#search-panel {
	position: absolute; top: 12px; left: 56px; z-index: 1000; width: 320px;
}
#search-input {
	width: 100%; padding: 10px 12px; border: none; border-radius: 6px;
	box-shadow: 0 1px 6px rgba(0, 0, 0, 0.3); font-size: 14px;
}
#search-results {
	list-style: none; margin-top: 4px; background: #fff; border-radius: 6px;
	box-shadow: 0 1px 6px rgba(0, 0, 0, 0.3); overflow: hidden; padding: 0;
}
#search-results li { padding: 8px 12px; cursor: pointer; font-size: 13px; }
#search-results li:hover { background: #eef; }

#sidebar {
	position: absolute; top: 0; right: 0; z-index: 1000; width: 340px; height: 100%;
	background: #fff; box-shadow: -2px 0 8px rgba(0, 0, 0, 0.2);
	display: flex; flex-direction: column;
}
#sidebar-header { padding: 14px 16px; border-bottom: 1px solid #ddd; }
#sidebar-header h1 { font-size: 16px; margin-bottom: 8px; }
#year-filter { display: flex; gap: 10px; font-size: 12px; margin-bottom: 6px; }
#year-filter input { width: 70px; padding: 3px 6px; }
#result-count { font-size: 12px; color: #666; }

#results { list-style: none; padding: 0; overflow-y: auto; flex: 1; }
#results li {
	display: flex; gap: 10px; padding: 10px 16px; border-bottom: 1px solid #eee; cursor: pointer;
}
#results li:hover { background: #f5f7ff; }
#results img { width: 64px; height: 78px; object-fit: cover; background: #ddd; flex-shrink: 0; }
.result-meta { font-size: 12px; color: #444; }
.result-title { font-size: 13px; font-weight: 600; margin-bottom: 4px; }
.download-btn {
	display: inline-block; margin-top: 6px; padding: 4px 10px; font-size: 12px;
	background: #2b6cb0; color: #fff; border-radius: 4px; text-decoration: none;
}
.download-btn:hover { background: #234e82; }

#spinner {
	position: absolute; top: 16px; left: 50%; transform: translateX(-50%); z-index: 1100;
	width: 28px; height: 28px; border: 3px solid #ccc; border-top-color: #2b6cb0;
	border-radius: 50%; animation: spin 0.8s linear infinite;
}
@keyframes spin { to { transform: translateX(-50%) rotate(360deg); } }

#toast {
	position: absolute; bottom: 24px; left: 50%; transform: translateX(-50%); z-index: 1100;
	background: #c53030; color: #fff; padding: 10px 18px; border-radius: 6px; font-size: 13px;
}

#hint {
	position: absolute; bottom: 24px; left: 50%; transform: translateX(-50%); z-index: 900;
	background: rgba(255, 255, 255, 0.9); padding: 8px 16px; border-radius: 6px; font-size: 13px;
}
```

- [ ] **Step 3: Create public/js/app.js**

```js
/* TopoFinder frontend — Leaflet map + results sidebar */
(function () {
	'use strict';

	const map = L.map('map').setView([40.1549, -98.5357], 4);
	L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
		maxZoom: 19,
		attribution: '&copy; OpenStreetMap contributors',
	}).addTo(map);

	const el = {
		searchInput: document.getElementById('search-input'),
		searchResults: document.getElementById('search-results'),
		sidebar: document.getElementById('sidebar'),
		results: document.getElementById('results'),
		resultCount: document.getElementById('result-count'),
		yearMin: document.getElementById('year-min'),
		yearMax: document.getElementById('year-max'),
		spinner: document.getElementById('spinner'),
		toast: document.getElementById('toast'),
		hint: document.getElementById('hint'),
	};

	let allItems = [];
	let footprint = null;
	let clickMarker = null;
	let toastTimer = null;

	function showToast(message) {
		el.toast.textContent = message;
		el.toast.hidden = false;
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => { el.toast.hidden = true; }, 4000);
	}

	function setLoading(isLoading) {
		el.spinner.hidden = !isLoading;
	}

	async function fetchJson(url) {
		const res = await fetch(url);
		const body = await res.json();
		if (!body.success) throw new Error(body.error || 'Request failed');
		return body.data;
	}

	// --- Place search ---
	let searchTimer = null;
	el.searchInput.addEventListener('input', () => {
		clearTimeout(searchTimer);
		const q = el.searchInput.value.trim();
		if (q.length < 3) { el.searchResults.hidden = true; return; }
		searchTimer = setTimeout(() => runGeocode(q), 400);
	});

	async function runGeocode(q) {
		try {
			const matches = await fetchJson('/api/geocode?q=' + encodeURIComponent(q));
			el.searchResults.innerHTML = '';
			el.searchResults.hidden = matches.length === 0;
			matches.forEach((m) => {
				const li = document.createElement('li');
				li.textContent = m.name;
				li.addEventListener('click', () => {
					el.searchResults.hidden = true;
					el.searchInput.value = m.name;
					map.flyTo([m.lat, m.lon], 11);
					loadMaps(m.lat, m.lon);
				});
				el.searchResults.appendChild(li);
			});
		} catch (err) {
			showToast('Place search failed: ' + err.message);
		}
	}

	// --- Map click ---
	map.on('click', (e) => {
		loadMaps(e.latlng.lat, e.latlng.lng);
	});

	async function loadMaps(lat, lon) {
		setLoading(true);
		el.hint.hidden = true;
		if (clickMarker) map.removeLayer(clickMarker);
		clickMarker = L.marker([lat, lon]).addTo(map);
		try {
			const data = await fetchJson('/api/maps?lat=' + lat + '&lon=' + lon);
			allItems = data.items;
			const years = allItems.map((i) => i.year).filter((y) => y !== null);
			el.yearMin.value = years.length ? Math.min(...years) : '';
			el.yearMax.value = years.length ? Math.max(...years) : '';
			renderResults();
			el.sidebar.hidden = false;
		} catch (err) {
			showToast('Map search failed: ' + err.message);
		} finally {
			setLoading(false);
		}
	}

	// --- Results rendering + year filter ---
	el.yearMin.addEventListener('change', renderResults);
	el.yearMax.addEventListener('change', renderResults);

	function filteredItems() {
		const min = Number(el.yearMin.value) || 0;
		const max = Number(el.yearMax.value) || 9999;
		return allItems.filter((i) => i.year === null || (i.year >= min && i.year <= max));
	}

	function renderResults() {
		const items = filteredItems();
		el.results.innerHTML = '';
		el.resultCount.textContent = items.length + ' of ' + allItems.length + ' maps';
		items.forEach((item) => {
			const li = document.createElement('li');

			const img = document.createElement('img');
			img.loading = 'lazy';
			img.alt = '';
			if (item.thumbnailUrl) img.src = item.thumbnailUrl;
			li.appendChild(img);

			const info = document.createElement('div');
			const title = document.createElement('div');
			title.className = 'result-title';
			title.textContent = item.title || 'Untitled map';
			info.appendChild(title);

			const meta = document.createElement('div');
			meta.className = 'result-meta';
			const parts = [];
			if (item.year) parts.push(item.year);
			if (item.scale) parts.push('1:' + item.scale.toLocaleString());
			if (item.state) parts.push(item.state);
			meta.textContent = parts.join(' · ');
			info.appendChild(meta);

			if (item.downloadUrl) {
				const a = document.createElement('a');
				a.className = 'download-btn';
				a.href = item.downloadUrl;
				a.textContent = 'Download GeoPDF';
				a.target = '_blank';
				a.rel = 'noopener';
				a.addEventListener('click', (e) => e.stopPropagation());
				info.appendChild(a);
			}
			li.appendChild(info);

			li.addEventListener('mouseenter', () => showFootprint(item.bbox));
			li.addEventListener('mouseleave', hideFootprint);
			li.addEventListener('click', () => {
				if (item.bbox) {
					map.fitBounds([[item.bbox[1], item.bbox[0]], [item.bbox[3], item.bbox[2]]]);
				}
			});

			el.results.appendChild(li);
		});
	}

	function showFootprint(bbox) {
		hideFootprint();
		if (!bbox) return;
		footprint = L.rectangle(
			[[bbox[1], bbox[0]], [bbox[3], bbox[2]]],
			{ color: '#c53030', weight: 2, fillOpacity: 0.08 }
		).addTo(map);
	}

	function hideFootprint() {
		if (footprint) {
			map.removeLayer(footprint);
			footprint = null;
		}
	}
})();
```

- [ ] **Step 4: Manual verification against live upstreams**

Run: `cd /d/TopoFinder && npm start`
Then in a browser at `http://localhost:3000` verify:
1. Map loads centered on the US; hint banner visible
2. Type "Denver" in search → dropdown of place matches appears
3. Pick a match → map flies there, sidebar fills with topo map cards (thumbnails, year, scale)
4. Click elsewhere on the map → sidebar refreshes for the new location
5. Hover a card → red footprint rectangle appears on the map; leave → disappears
6. Click a card → map zooms to footprint
7. Narrow year range inputs → list shrinks; count updates
8. Download button opens a USGS GeoPDF in a new tab

If TNM returns zero items for a click in a valid US location, log the raw upstream response and adjust `datasets`/param names in `src/services/tnm.js` to match the live API (the fixture shape in Task 4 is the contract; only the outbound query params may need tuning).

- [ ] **Step 5: Run full test suite (regression check)**

Run: `cd /d/TopoFinder && npm test`
Expected: PASS — all backend tests still green.

- [ ] **Step 6: Commit**

```bash
git add public/
git commit -m "feat: add Leaflet frontend with place search, results sidebar, footprints, year filter"
```

---

### Task 8: README and coverage check

**Files:**
- Create: `README.md`

**Interfaces:**
- Consumes: everything above; no new code.

- [ ] **Step 1: Run coverage**

Run: `cd /d/TopoFinder && node --test --experimental-test-coverage test/`
Expected: `src/` files ≥ 80% line coverage. If a file is below, add unit tests for its uncovered branches (validators and normalizer edge cases are the usual gaps) before proceeding.

- [ ] **Step 2: Write README.md**

```markdown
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
```

- [ ] **Step 3: Commit**

```bash
git add README.md
git commit -m "docs: add README with quick start and API reference"
```
