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
