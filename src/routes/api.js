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
			// Round to 8 decimal places to avoid floating-point precision issues
			bbox = [
				Math.round((lon - POINT_BUFFER_DEG) * 1e8) / 1e8,
				Math.round((lat - POINT_BUFFER_DEG) * 1e8) / 1e8,
				Math.round((lon + POINT_BUFFER_DEG) * 1e8) / 1e8,
				Math.round((lat + POINT_BUFFER_DEG) * 1e8) / 1e8,
			];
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

	return router;
}

module.exports = { createApiRouter };
