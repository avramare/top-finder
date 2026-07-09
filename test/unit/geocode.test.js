const { test } = require('node:test');
const assert = require('node:assert/strict');
const { search } = require('../../src/services/geocode');
const { UpstreamError } = require('../../src/services/tnm');

// Mock global fetch
const originalFetch = global.fetch;

function mockFetch(status, body, shouldThrow = false) {
	return async (url, options) => {
		if (shouldThrow) {
			throw new Error('Network error');
		}
		return {
			ok: status === 200,
			status,
			json: async () => body,
		};
	};
}

test('search returns normalized items from valid Nominatim response', async () => {
	const response = [
		{ display_name: 'Denver, Colorado, USA', lat: '39.74', lon: '-104.99' },
		{ display_name: 'Denver, Colorado', lat: '39.75', lon: '-104.98' },
	];
	global.fetch = mockFetch(200, response);

	const result = await search('Denver');
	assert.deepEqual(result, [
		{ name: 'Denver, Colorado, USA', lat: 39.74, lon: -104.99 },
		{ name: 'Denver, Colorado', lat: 39.75, lon: -104.98 },
	]);
});

test('search returns empty array for non-array response', async () => {
	global.fetch = mockFetch(200, { type: 'FeatureCollection', features: [] });
	const result = await search('Denver');
	assert.deepEqual(result, []);
});

test('search throws UpstreamError on non-ok response', async () => {
	global.fetch = mockFetch(503, { error: 'Service unavailable' });
	await assert.rejects(
		() => search('Denver'),
		(err) => err instanceof UpstreamError && err.message.includes('503')
	);
});

test('search throws UpstreamError on network failure', async () => {
	global.fetch = mockFetch(200, {}, true);
	await assert.rejects(
		() => search('Denver'),
		(err) => err instanceof UpstreamError && err.message.includes('Nominatim request failed')
	);
});
