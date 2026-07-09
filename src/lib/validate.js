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
