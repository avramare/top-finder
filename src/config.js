const config = {
	port: Number(process.env.PORT) || 3000,
	tnmBaseUrl: 'https://tnmaccess.nationalmap.gov/api/v1/products',
	nominatimUrl: 'https://nominatim.openstreetmap.org/search',
	userAgent: 'TopoFinder/0.1 (personal side project)',
	upstreamTimeoutMs: 15_000,
	cacheTtl: {
		geocodeMs: 24 * 60 * 60 * 1000,
		mapsMs: 60 * 60 * 1000,
	},
	rateLimit: { windowMs: 60_000, max: 60 },
	maxBboxDegrees: 4,
	defaultMax: 25,
	maxQueryLength: 200,
};

module.exports = config;
