function createCache() {
	const store = new Map();

	function get(key) {
		const entry = store.get(key);
		if (!entry) return undefined;
		if (Date.now() > entry.expiresAt) {
			store.delete(key);
			return undefined;
		}
		return entry.value;
	}

	function set(key, value, ttlMs) {
		store.set(key, { value, expiresAt: Date.now() + ttlMs });
	}

	return { get, set };
}

module.exports = { createCache };
