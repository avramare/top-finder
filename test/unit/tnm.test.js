const { test } = require('node:test');
const assert = require('node:assert/strict');
const fixture = require('../fixtures/tnm-response.json');
const { normalizeTnmItem, searchMaps, UpstreamError } = require('../../src/services/tnm');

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

test('searchMaps throws UpstreamError when the response body is invalid JSON', async () => {
	const originalFetch = globalThis.fetch;
	globalThis.fetch = async () => ({
		ok: true,
		status: 200,
		json: async () => {
			throw new SyntaxError('Unexpected end of JSON input');
		},
	});
	try {
		await assert.rejects(
			searchMaps({ bbox: [-105.25, 39.625, -105.125, 39.75], offset: 0, max: 10 }),
			UpstreamError
		);
	} finally {
		globalThis.fetch = originalFetch;
	}
});
