/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck A tool for the Mac, not part of the app
// Takes the pictures of the guides in "docs" from the demo, for every language with a folder there or only for the ones given.
// sharp writes the WebP files. Only the scripts for pictures need it, so it is not a dependency:
// npm run build && npm install --no-save sharp && node scripts/guide-shots.mjs [de]
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { devices, webkit } from '@playwright/test';
import { languages } from '../src/lib/i18n/index.ts';

const sharp = createRequire(import.meta.url)('sharp');
const app = fileURLToPath(new URL('..', import.meta.url));
const target = join(app, '../docs/bilder/anleitungen');
const temp = mkdtempSync(join(tmpdir(), 'guide-shots-'));
const hideDemo = 'form:has(#scenario) { display: none !important }';
const mac = { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1.5, colorScheme: 'dark', reducedMotion: 'reduce' };
const phone = { viewport: { width: 390, height: 774 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 15'].userAgent, colorScheme: 'dark', reducedMotion: 'reduce' };

/** Runs a demo with one scenario and takes pictures: [name, address, window, what to do before, what to show] */
async function take(browser, language, port, scenario, shots) {
	const text = languages[language].texts;
	const base = `http://localhost:${port}`;
	const server = spawn('node', ['server.js'], { cwd: app, env: { ...process.env, DEMO: '1', PORT: String(port), DATA_DIR: join(temp, String(port)) }, stdio: 'ignore' });
	try {
		for (let i = 0; i < 100; i++) {
			if (await fetch(`${base}/login`).then(() => true, () => false)) break;
			await new Promise((done) => setTimeout(done, 100));
		}
		const locale = languages[language].locale;
		const first = await browser.newContext({ locale, ...mac });
		const page = await first.newPage();
		page.setDefaultTimeout(10_000);
		await page.goto(`${base}/login`, { waitUntil: 'networkidle' });
		await page.getByLabel(text.login.name).fill('demo');
		await page.getByLabel(text.login.password).fill('demo');
		await page.getByRole('button', { name: text.login.submit }).click();
		const choice = page.locator('#scenario');
		await choice.waitFor();
		if ((await choice.inputValue()) !== scenario) {
			await Promise.all([page.waitForResponse((response) => response.url().endsWith('/demo')), choice.selectOption(scenario)]);
			await page.waitForTimeout(800);
		}
		const later = page.getByRole('button', { name: text.general.later }).first();
		if (await later.isVisible()) {
			await later.click();
			await later.waitFor({ state: 'hidden' });
		}
		// One sign-in for all pictures, the demo allows only a few
		const signedIn = await first.storageState();
		await Promise.all(
			shots.map(async ([name, path, options, before, find]) => {
				const { expert, signedOut, ...window } = options;
				const context = await browser.newContext({ locale, ...window, ...(signedOut ? {} : { storageState: signedIn }) });
				if (expert) await context.addCookies([{ name: 'expert', value: '1', url: base }]);
				const page = await context.newPage();
				page.setDefaultTimeout(15_000);
				await page.goto(base + path, { waitUntil: 'networkidle' });
				await page.addStyleTag({ content: hideDemo });
				await before?.(page, text);
				await page.addStyleTag({ content: hideDemo });
				await page.waitForTimeout(700);
				const box = find && (await find(page, text).boundingBox());
				const clip = box && { x: box.x - 24, y: box.y - 24, width: box.width + 48, height: box.height + 48 };
				await sharp(await page.screenshot(clip ? { clip } : {})).webp({ quality: 88, smartSubsample: true }).toFile(join(target, language, `${name}.webp`));
			})
		);
	} finally {
		server.kill();
	}
}

const selectAll = (page, text) => page.getByRole('button', { name: text.updates.selectAll }).first().click();
const problems = [
	// Without the hint that belongs to the demo
	['anmelden', '/login', { ...mac, viewport: { width: 1280, height: 800 }, signedOut: true }, (page) => page.locator('section p').first().evaluate((hint) => hint.remove())],
	['uebersicht', '/', mac],
	['uebersicht-hell', '/', { ...mac, colorScheme: 'light' }],
	['dienst', '/dienst/104', mac],
	['backups', '/backups', mac],
	['aufgaben', '/aufgaben', mac],
	['speicher', '/speicher', mac],
	['netzwerk', '/netzwerk', mac],
	['suche', '/', mac, async (page, text) => {
		await page.getByRole('button', { name: text.menu.search.button }).click();
		await page.getByRole('dialog').locator('input').first().fill(text.menu.search.placeholder.match(/[„“"«]([^“”"»]+)[“”"»]/)[1]);
	}],
	['iphone-uebersicht', '/', phone],
	['iphone-dienst', '/dienst/104', phone],
	['updates', '/updates', { ...mac, viewport: { width: 1280, height: 980 } }, selectAll],
	['os-updates', '/updates?art=os', { ...mac, viewport: { width: 1280, height: 980 } }, selectAll],
	['profi-ansicht', '/updates?art=os', { ...mac, viewport: { width: 1280, height: 980 }, expert: true }, (page, text) => page.getByLabel(text.security.details('Grafana')).click()],
	['hosts', '/updates?art=os', { ...mac, viewport: { width: 1280, height: 2400 } }, undefined, (page, text) => page.locator('section').filter({ has: page.getByRole('heading', { name: text.updates.hosts.title }) }).last()],
	['eigener-container', '/updates?art=os', { ...mac, viewport: { width: 1280, height: 2400 } }, (page) => page.locator('section[aria-labelledby=own] summary').click(), (page) => page.locator('section[aria-labelledby=own]')],
	['konto', '/konto', { ...mac, viewport: { width: 1280, height: 940 } }],
	// The last run that did not go well: it shows what schedules do then
	['zeitplaene', '/zeitplaene', mac, (page, text) => page.getByRole('region', { name: text.schedules.history.title }).getByRole('button').nth(-3).click()],
	['benachrichtigungen', '/einstellungen/benachrichtigungen', { ...mac, viewport: { width: 880, height: 944 } }, async (page, text) => {
		await page.getByRole('button', { name: text.notify.on }).click();
		await page.waitForTimeout(500);
	}]
];
const oldAgent = [['update-agent', '/einstellungen/update-agent', { ...mac, viewport: { width: 1280, height: 980 } }]];

const wanted = process.argv.length > 2 ? process.argv.slice(2) : readdirSync(target);
const browser = await webkit.launch();
try {
	for (const [index, language] of wanted.entries()) {
		if (!languages[language]) throw new Error(`The app has no language "${language}"`);
		mkdirSync(join(target, language), { recursive: true });
		await Promise.all([take(browser, language, 4430 + index * 2, 'problems', problems), take(browser, language, 4431 + index * 2, 'old-helper', oldAgent)]);
		console.log(language, problems.length + oldAgent.length, 'pictures');
	}
} finally {
	await browser.close();
	rmSync(temp, { recursive: true, force: true });
}
