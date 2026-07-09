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
