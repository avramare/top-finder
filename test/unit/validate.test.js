const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseQuery, parsePoint, parseBbox, parsePagination } = require('../../src/lib/validate');

test('parseQuery accepts normal place name', () => {
	assert.deepEqual(parseQuery('  Denver, CO '), { ok: true, value: 'Denver, CO' });
});

test('parseQuery rejects empty and missing', () => {
	assert.equal(parseQuery('').ok, false);
	assert.equal(parseQuery(undefined).ok, false);
	assert.equal(parseQuery('   ').ok, false);
});

test('parseQuery rejects over 200 chars', () => {
	assert.equal(parseQuery('x'.repeat(201)).ok, false);
});

test('parsePoint accepts valid coordinates', () => {
	assert.deepEqual(parsePoint('39.7', '-104.9'), { ok: true, value: { lat: 39.7, lon: -104.9 } });
});

test('parsePoint rejects out-of-range and non-numeric', () => {
	assert.equal(parsePoint('91', '0').ok, false);
	assert.equal(parsePoint('0', '181').ok, false);
	assert.equal(parsePoint('abc', '0').ok, false);
	assert.equal(parsePoint(undefined, undefined).ok, false);
});

test('parseBbox accepts valid w,s,e,n', () => {
	assert.deepEqual(parseBbox('-105,39,-104,40'), { ok: true, value: [-105, 39, -104, 40] });
});

test('parseBbox rejects malformed input', () => {
	assert.equal(parseBbox('1,2,3').ok, false);
	assert.equal(parseBbox('a,b,c,d').ok, false);
	assert.equal(parseBbox(undefined).ok, false);
});

test('parseBbox rejects inverted bounds', () => {
	assert.equal(parseBbox('-104,40,-105,39').ok, false);
});

test('parseBbox rejects area larger than 4x4 degrees', () => {
	assert.equal(parseBbox('-110,35,-105.5,40').ok, false);
	assert.equal(parseBbox('-110,35,-115,40').ok, false);
});

test('parsePagination applies defaults and caps max at 100', () => {
	assert.deepEqual(parsePagination(undefined, undefined), { ok: true, value: { offset: 0, max: 50 } });
	assert.deepEqual(parsePagination('10', '500'), { ok: true, value: { offset: 10, max: 100 } });
});

test('parsePagination rejects negative or non-numeric', () => {
	assert.equal(parsePagination('-1', '10').ok, false);
	assert.equal(parsePagination('x', '10').ok, false);
});
