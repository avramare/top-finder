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
