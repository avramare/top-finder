const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('node:path');
const config = require('./config');
const { createApiRouter } = require('./routes/api');
const tnmService = require('./services/tnm');
const geocodeService = require('./services/geocode');

function createApp({ tnm = tnmService, geocode = geocodeService } = {}) {
	const app = express();

	app.use(
		helmet({
			contentSecurityPolicy: {
				directives: {
					defaultSrc: ["'self'"],
					scriptSrc: ["'self'", 'https://unpkg.com'],
					styleSrc: ["'self'", "'unsafe-inline'", 'https://unpkg.com'],
					imgSrc: ["'self'", 'data:', 'https:'],
					connectSrc: ["'self'"],
				},
			},
			crossOriginEmbedderPolicy: false,
		})
	);

	app.use(
		'/api',
		rateLimit({
			windowMs: config.rateLimit.windowMs,
			max: config.rateLimit.max,
			standardHeaders: true,
			legacyHeaders: false,
		})
	);

	app.use('/api', createApiRouter({ tnm, geocode }));

	app.use(express.static(path.join(__dirname, '..', 'public')));

	app.use((req, res) => {
		res.status(404).json({ success: false, data: null, error: 'Not found' });
	});

	// eslint-disable-next-line no-unused-vars
	app.use((err, req, res, next) => {
		console.error('[error]', req.method, req.originalUrl, err.message);
		res.status(500).json({ success: false, data: null, error: 'Internal server error' });
	});

	return app;
}

module.exports = { createApp };
