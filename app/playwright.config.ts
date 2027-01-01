import { defineConfig, devices } from '@playwright/test';

/** GitHub runs the two halves side by side: E2E_PART=mac or E2E_PART=iphone. Without it, everything runs. */
const part = process.env.E2E_PART;
if (part && part !== 'mac' && part !== 'iphone') throw new Error('E2E_PART must be mac or iphone');

// The demo state is shared by a whole server. Each combination of device and
// test file therefore gets its own server, so all can run at the same time.
// Browsers refuse some ports, for example 4190.
const targets = [
	{ name: 'mac-app', device: devices['Desktop Safari'], file: 'app.test.ts', port: 4173 },
	{ name: 'iphone-app', device: devices['iPhone 15'], file: 'app.test.ts', port: 4174 },
	{ name: 'mac-control', device: devices['Desktop Safari'], file: 'control.test.ts', port: 4175 },
	{ name: 'iphone-control', device: devices['iPhone 15'], file: 'control.test.ts', port: 4176 },
	{ name: 'mac-update', device: devices['Desktop Safari'], file: 'update.test.ts', port: 4177 },
	{ name: 'iphone-update', device: devices['iPhone 15'], file: 'update.test.ts', port: 4178 },
	{ name: 'mac-bulk', device: devices['Desktop Safari'], file: 'bulk.test.ts', port: 4179 },
	{ name: 'iphone-bulk', device: devices['iPhone 15'], file: 'bulk.test.ts', port: 4180 },
	{ name: 'mac-schedules', device: devices['Desktop Safari'], file: 'schedules.test.ts', port: 4181 },
	{ name: 'iphone-schedules', device: devices['iPhone 15'], file: 'schedules.test.ts', port: 4182 },
	{ name: 'mac-os', device: devices['Desktop Safari'], file: 'os.test.ts', port: 4183 },
	{ name: 'iphone-os', device: devices['iPhone 15'], file: 'os.test.ts', port: 4184 },
	{ name: 'mac-helpers', device: devices['Desktop Safari'], file: 'helpers-page.test.ts', port: 4185 },
	{ name: 'iphone-helpers', device: devices['iPhone 15'], file: 'helpers-page.test.ts', port: 4186 },
	{ name: 'mac-notify', device: devices['Desktop Safari'], file: 'notify.test.ts', port: 4187 },
	{ name: 'iphone-notify', device: devices['iPhone 15'], file: 'notify.test.ts', port: 4188 },
	{ name: 'mac-version', device: devices['Desktop Safari'], file: 'version.test.ts', port: 4189 },
	{ name: 'iphone-version', device: devices['iPhone 15'], file: 'version.test.ts', port: 4191 },
	{ name: 'mac-language', device: devices['Desktop Safari'], file: 'language.test.ts', port: 4192 },
	{ name: 'iphone-language', device: devices['iPhone 15'], file: 'language.test.ts', port: 4193 },
	{ name: 'mac-account', device: devices['Desktop Safari'], file: 'account.test.ts', port: 4194 },
	{ name: 'iphone-account', device: devices['iPhone 15'], file: 'account.test.ts', port: 4195 },
	{ name: 'api', device: devices['iPhone 15'], file: 'api.test.ts', port: 4196 },
	{ name: 'mac-phones', device: devices['Desktop Safari'], file: 'phone-messages.test.ts', port: 4197 },
	{ name: 'iphone-phones', device: devices['iPhone 15'], file: 'phone-messages.test.ts', port: 4198 },
	{ name: 'mac-report', device: devices['Desktop Safari'], file: 'report.test.ts', port: 4199 },
	{ name: 'iphone-report', device: devices['iPhone 15'], file: 'report.test.ts', port: 4200 },
	{ name: 'api-schedules', device: devices['iPhone 15'], file: 'api-schedules.test.ts', port: 4201 }
].filter(({ name }) => !part || (name.startsWith('mac-') ? 'mac' : 'iphone') === part);

export default defineConfig({
	testDir: 'tests/e2e',
	// The computers of GitHub are small.
	workers: process.env.CI ? 4 : targets.length,
	fullyParallel: false,
	reporter: 'list',
	timeout: 60_000,
	expect: { timeout: process.env.CI ? 10_000 : 5_000 },
	use: { locale: 'de-DE', actionTimeout: 8_000 },
	projects: targets.map(({ name, device, file, port }) => ({
		name,
		testMatch: file,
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
