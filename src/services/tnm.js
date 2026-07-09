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

	let body;
	try {
		body = await res.json();
	} catch (err) {
		throw new UpstreamError(`TNM returned invalid JSON: ${err.message}`);
	}
	const items = Array.isArray(body.items) ? body.items.map(normalizeTnmItem) : [];
	return { total: Number.isFinite(body.total) ? body.total : items.length, items };
}

module.exports = { normalizeTnmItem, searchMaps, UpstreamError };
