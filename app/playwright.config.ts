import { defineConfig, devices } from '@playwright/test';

// The demo scenario is shared by a whole server. Each device therefore gets its
// own server, so both can be tested at the same time.
const targets = [
	{ name: 'mac-safari', device: devices['Desktop Safari'], port: 4173 },
	{ name: 'iphone', device: devices['iPhone 15'], port: 4174 }
];

export default defineConfig({
	testDir: 'tests/e2e',
	workers: targets.length,
	fullyParallel: false,
	reporter: 'list',
	timeout: 20_000,
	use: { locale: 'de-DE' },
	projects: targets.map(({ name, device, port }) => ({
		name,
		use: { ...device, baseURL: `http://localhost:${port}` }
	})),
	webServer: targets.map(({ name, port }) => ({
		// Needs a build first: npm run build
		command: 'node server.js',
		env: { DEMO: '1', PORT: String(port), DATA_DIR: `test-results/data-${name}` },
		url: `http://localhost:${port}/login`,
		reuseExistingServer: false
	}))
});
