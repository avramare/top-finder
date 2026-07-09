const { createApp } = require('./src/app');
const config = require('./src/config');

const app = createApp();
app.listen(config.port, () => {
	console.log(`TopoFinder listening on http://localhost:${config.port}`);
});
