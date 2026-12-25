/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck A tool for the Mac, not part of the app
// Takes the pictures for the website (folder "website") from the demo, together with the places that can be clicked.
// Only on a Mac (sips writes the AVIF files): npm run build && node scripts/website-shots.mjs
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { devices, webkit } from '@playwright/test';

const app = fileURLToPath(new URL('..', import.meta.url));
const site = join(app, '../website');
const temp = mkdtempSync(join(tmpdir(), 'website-shots-'));
const mac = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 };
const phone = { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 15'].userAgent };
const variants = [
	{ name: 'mac-hell', port: 4401, options: { ...mac, colorScheme: 'light' } },
	{ name: 'mac-dunkel', port: 4402, options: { ...mac, colorScheme: 'dark' } },
	{ name: 'iphone-hell', port: 4403, options: { ...phone, colorScheme: 'light' } },
	{ name: 'iphone-dunkel', port: 4404, options: { ...phone, colorScheme: 'dark' } }
];

/** Everything visible that can be clicked: [label, address or null, left, top, width, height], the place in percent. */
const findSpots = () => {
	const round = (value) => Math.round(value * 100) / 100;
	const dialog = document.querySelector('dialog[open]');
	return [...(dialog ?? document).querySelectorAll('a[href], button, summary, label, [role=option]')].flatMap((element) => {
		const box = element.getBoundingClientRect();
		const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
		// A link can cover its whole card or row with ::after
		const card = getComputedStyle(element, '::after').position === 'absolute' ? element.offsetParent?.getBoundingClientRect() : null;
		const area = card ?? box;
		if (box.width < 5 || box.y < 0 || !top || !(element.contains(top) || card)) return [];
		const label = (element.getAttribute('aria-label') ?? element.textContent).replace(/\s+/g, ' ').trim();
		return [[label, element.getAttribute('href'), round((area.x / innerWidth) * 100), round((area.y / innerHeight) * 100), round((area.width / innerWidth) * 100), round((Math.min(area.height, innerHeight - area.y) / innerHeight) * 100)]];
	});
};

async function take({ name, port, options }) {
	const base = `http://localhost:${port}`;
	const isPhone = name.startsWith('iphone');
	const server = spawn('node', ['server.js'], { cwd: app, env: { ...process.env, DEMO: '1', PORT: String(port), DATA_DIR: join(temp, name) }, stdio: 'ignore' });
	const browser = await webkit.launch();
	const screens = {};
	try {
		for (let i = 0; i < 100; i++) {
			if (await fetch(`${base}/login`).then(() => true, () => false)) break;
			await new Promise((done) => setTimeout(done, 200));
		}
		const context = await browser.newContext({ locale: 'de-DE', timezoneId: 'Europe/Berlin', ...options });
		const page = await context.newPage();
		page.setDefaultTimeout(10_000);
		await page.goto(`${base}/login`, { waitUntil: 'networkidle' });
		await page.getByLabel('Name').fill('demo');
		await page.getByLabel('Passwort').fill('demo');
		await page.getByRole('button', { name: 'Anmelden' }).click();
		await page.getByLabel('Demo').waitFor();

		const hideDemo = () => page.addStyleTag({ content: 'form:has(#scenario) { display: none !important }' });
		const shot = async (id) => {
			// Safari blurs what lies below the header only after a repaint
			await page.evaluate(async () => {
				const main = document.querySelector('main');
				main.style.opacity = '0.99';
				await new Promise((done) => setTimeout(done, 80));
				main.style.opacity = '';
			});
			if (!isPhone) await page.mouse.move(1, 400);
			await page.waitForTimeout(150);
			const png = join(temp, `${name}-${id}.png`);
			await page.screenshot({ path: png });
			screens[id] = await page.evaluate(findSpots);
			mkdirSync(join(site, 'bilder', name), { recursive: true });
			execFileSync('sips', ['-s', 'format', 'avif', '-s', 'formatOptions', '60', png, '--out', join(site, 'bilder', name, `${id}.avif`)], { stdio: 'ignore' });
		};
		const go = async (path) => {
			await page.goto(base + path, { waitUntil: 'networkidle' });
			await hideDemo();
			// Loading the same page again keeps the place it was scrolled to
			await page.evaluate(() => scrollTo(0, 0));
			await page.waitForTimeout(300);
		};
		/** On the phone, scrolls this just below the header. Everything fits on the Mac. */
		const below = async (locator, around) => {
			if (isPhone) await locator.evaluate((e, selector) => scrollTo(0, e.closest(selector).getBoundingClientRect().y + scrollY - 76), around);
		};
		const open = async (id, path) => {
			await go(path);
			await shot(id);
		};

		await go('/');
		const later = page.getByRole('button', { name: 'Später' }).first();
		if (await later.isVisible()) {
			await later.click();
			await later.waitFor({ state: 'hidden' });
		}
		await open('start', '/');
		await page.getByRole('button', { name: 'Suchen' }).click();
		await page.getByRole('dialog').locator('input').first().fill('jelly neu');
		await page.waitForTimeout(300);
		await shot('suche');
		for (const vmid of [103, 104, 201, 202]) await open(`dienst-${vmid}`, `/dienst/${vmid}`);
		await open('backups', '/backups');
		await open('aufgaben', '/aufgaben');
		await open('speicher', '/speicher');
		await open('netzwerk', '/netzwerk');
		await open('einstellungen', '/einstellungen');
		await open('helfer', '/einstellungen/update-helfer');
		await go('/einstellungen/benachrichtigungen');
		await page.getByRole('button', { name: 'Einschalten' }).click();
		await page.waitForTimeout(500);
		await hideDemo();
		await shot('push');

		await open('zeitplaene', '/zeitplaene');

		await go('/');
		await page.getByRole('button', { name: 'Starten' }).first().click();
		await page.getByText('3 Probleme gefunden').waitFor();
		await page.getByRole('status').filter({ hasText: 'Paperless' }).first().waitFor({ timeout: 1000 }).catch(() => undefined);
		await shot('gestartet');

		// Nothing in the way of an update
		await page.goto(`${base}/`, { waitUntil: 'networkidle' });
		await Promise.all([page.waitForResponse((response) => response.url().endsWith('/demo')), page.getByLabel('Demo').selectOption('healthy')]);
		await page.waitForTimeout(800);
		await context.addCookies([{ name: 'expert', value: '1', url: base }]);
		await go('/updates?art=os');
		await page.getByText('Lücken').first().waitFor();
		await page.waitForTimeout(500);
		await shot('os');
		await page.getByLabel('Grafana: Pakete und Lücken').click();
		await page.waitForTimeout(400);
		await below(page.getByLabel('Grafana: Pakete und Lücken'), 'li');
		await shot('luecken');

		await open('updates', '/updates');
		await page.locator('input[name=vmid][value="203"]').check();
		await page.waitForTimeout(300);
		await below(page.locator('input[name=vmid]').first(), 'li');
		await shot('gewaehlt-1');
		await page.locator('input[name=vmid][value="202"]').check();
		await page.waitForTimeout(300);
		await below(page.locator('input[name=vmid]').first(), 'li');
		await shot('gewaehlt');
		await page.getByRole('button', { name: 'Jetzt aktualisieren' }).click();
		const running = page.getByRole('region', { name: 'Laufende Updates' });
		await running.waitFor();
		await hideDemo();
		// One picture for each change, until the run is over
		const seen = [];
		for (let last = ''; await running.isVisible(); await page.waitForTimeout(100)) {
			const text = await running.innerHTML({ timeout: 500 }).catch(() => last);
			const key = text.replace(/style="[^"]*"|aria-valuenow="\d+"/g, '');
			if (key === last) continue;
			last = key;
			await page.evaluate(() => scrollTo(0, 0));
			const id = `lauf-${seen.length + 1}`;
			await shot(id);
			seen.push(id);
		}
		const result = page.getByRole('region', { name: 'Letzter Lauf' });
		await result.waitFor();
		await page.waitForTimeout(500);
		await below(result, 'section');
		await shot('fertig');

		console.log(name, Object.keys(screens).join(' '));
		return [name, screens];
	} finally {
		await browser.close();
		server.kill();
	}
}

rmSync(join(site, 'bilder'), { recursive: true, force: true });
try {
	const all = Object.fromEntries(await Promise.all(variants.map(take)));
	writeFileSync(join(site, 'screens.js'), `// Written by app/scripts/website-shots.mjs\nwindow.SCREENS = ${JSON.stringify(all)};\n`);
} finally {
	rmSync(temp, { recursive: true, force: true });
}
