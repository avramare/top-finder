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
