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
