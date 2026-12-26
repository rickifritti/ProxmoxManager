/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck A tool for the Mac, not part of the app
// Takes the pictures for the website (folder "website") from the demo, together with the places that can be clicked.
// For every language of the app that has a page there, or only for the ones given.
// Only on a Mac (sips writes the AVIF files): npm run build && node scripts/website-shots.mjs [en]
// All scripts for pictures ask for less motion, so that no ring is caught while it fills.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { devices, webkit } from '@playwright/test';
import { FALLBACK, languages } from '../src/lib/i18n/index.ts';

const app = fileURLToPath(new URL('..', import.meta.url));
const site = join(app, '../website');
const temp = mkdtempSync(join(tmpdir(), 'website-shots-'));
const mac = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 };
const phone = { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 15'].userAgent };
const variants = [
	{ name: 'mac-hell', options: { ...mac, colorScheme: 'light' } },
	{ name: 'mac-dunkel', options: { ...mac, colorScheme: 'dark' } },
	{ name: 'iphone-hell', options: { ...phone, colorScheme: 'light' } },
	{ name: 'iphone-dunkel', options: { ...phone, colorScheme: 'dark' } }
];

/** What website/app.js has to find again, whatever the language: [key, label or its beginning] */
const keysOf = (text) => [
	['search', text.menu.search.button], ['updates', text.menu.updates], ['schedules', text.menu.schedules], ['settings', text.menu.settings], ['close', text.general.close],
	['start', text.services.power.start.label], ['startPaperless', text.services.power.start.of('Paperless')], ['rebootJellyfin', text.services.power.reboot.of('Jellyfin'), true],
	['mealie', 'Mealie 203', true], ['immich', 'Immich 202', true], ['updateNow', text.updates.start], ['os', 'OS · ', true], ['holes', text.security.details('Grafana')],
	['light', text.settings.themes.light], ['dark', text.settings.themes.dark], ['notifications', text.settings.notifications.title, true],
	['turnOn', text.notify.on]
];
/** The parts of a screen that the website shows on their own: [screen, what it is, how much of its width on the Mac] */
const cards = [
	['zeitplaene', () => [document.querySelector('main .card')]],
	['speicher', () => [document.querySelector('main .card'), [...document.querySelectorAll('main h3, main h2')].find((title) => title.textContent.trim() === 'pve-1')?.closest('.card')]],
	['netzwerk', () => [...document.querySelectorAll('main section.card')].slice(0, 2)],
	['luecken', () => [document.querySelector('input[name=vmid][value="105"]')?.closest('li')], 0.68]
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

/** Where cards are, in percent of the screen. On the phone, they end above the menu. */
const measure = (found, share) => {
	const menu = [...document.querySelectorAll('nav')].find((nav) => getComputedStyle(nav).position === 'fixed' && nav.offsetHeight);
	const bottom = menu?.getBoundingClientRect().top ?? innerHeight;
	return found.map((card) => {
		const box = card.getBoundingClientRect();
		// Without the border of the card, which gets its own on the website
		const [x, y, width, height] = [box.x + 1, box.y + 1, box.width * share - 2, Math.min(box.bottom, bottom) - box.y - 2];
		return [x / innerWidth, y / innerHeight, width / innerWidth, height / innerHeight].map((part) => Math.round(part * 10_000) / 100);
	});
};

async function take(language, { name, options }, port) {
	const text = languages[language].texts;
	const pictures = join(site, 'bilder', language, name);
	const base = `http://localhost:${port}`;
	const isPhone = name.startsWith('iphone');
	const server = spawn('node', ['server.js'], { cwd: app, env: { ...process.env, DEMO: '1', PORT: String(port), DATA_DIR: join(temp, `${language}-${name}`) }, stdio: 'ignore' });
	const browser = await webkit.launch();
	const screens = { cuts: {} };
	const keys = keysOf(text);
	try {
		for (let i = 0; i < 100; i++) {
			if (await fetch(`${base}/login`).then(() => true, () => false)) break;
			await new Promise((done) => setTimeout(done, 200));
		}
		const context = await browser.newContext({ locale: languages[language].locale, timezoneId: 'Europe/Berlin', reducedMotion: 'reduce', ...options });
		const page = await context.newPage();
		page.setDefaultTimeout(10_000);
		await page.goto(`${base}/login`, { waitUntil: 'networkidle' });
		await page.getByLabel(text.login.name).fill('demo');
		await page.getByLabel(text.login.password).fill('demo');
		await page.getByRole('button', { name: text.login.submit }).click();
		await page.locator('#scenario').waitFor();

		const hideDemo = () => page.addStyleTag({ content: 'form:has(#scenario) { display: none !important }' });
		const shot = async (id) => {
			// WebKit leaves out the blur of the header in pictures. Without it, the text below would shine through.
			await page.evaluate(() => (document.querySelector('header').style.backgroundColor = 'var(--page)'));
			if (!isPhone) await page.mouse.move(1, 400);
			await page.waitForTimeout(150);
			const png = join(temp, `${language}-${name}-${id}.png`);
			await page.screenshot({ path: png });
			screens[id] = (await page.evaluate(findSpots)).map((spot) => {
				const key = keys.find(([, label, only]) => (only ? spot[0].startsWith(label) : spot[0] === label))?.[0];
				return key ? [...spot, key] : spot;
			});
			const [, find, share = 1] = cards.find(([screen]) => screen === id) ?? [];
			if (find) screens.cuts[id] = await (await page.evaluateHandle(find)).evaluate(measure, isPhone ? 1 : share);
			mkdirSync(pictures, { recursive: true });
			execFileSync('sips', ['-s', 'format', 'avif', '-s', 'formatOptions', '60', png, '--out', join(pictures, `${id}.avif`)], { stdio: 'ignore' });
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
		const later = page.getByRole('button', { name: text.general.later }).first();
		if (await later.isVisible()) {
			await later.click();
			await later.waitFor({ state: 'hidden' });
		}
		await open('start', '/');
		await page.getByRole('button', { name: text.menu.search.button }).click();
		await page.getByRole('dialog').locator('input').first().fill(text.menu.search.placeholder.match(/[„“"«]([^“”"»]+)[“”"»]/)[1]);
		await page.waitForTimeout(300);
		await shot('suche');
		for (const vmid of [103, 104, 201, 202]) await open(`dienst-${vmid}`, `/dienst/${vmid}`);
		await open('backups', '/backups');
		await open('aufgaben', '/aufgaben');
		await open('speicher', '/speicher');
		await open('netzwerk', '/netzwerk');
		await go('/einstellungen');
		// From the colours to the notifications, both can be clicked on the website
		await below(page.locator('input[name=theme]').first(), 'fieldset');
		await shot('einstellungen');
		await open('konto', '/konto');
		await open('helfer', '/einstellungen/update-agent');
		await go('/einstellungen/benachrichtigungen');
		const turnOn = page.getByRole('button', { name: text.notify.on });
		// On the phone, the example messages come below the button
		await below(turnOn, 'button');
		await shot('push');
		await turnOn.click();
		await page.getByRole('link', { name: 'App Store' }).waitFor();
		await page.waitForTimeout(500);
		await hideDemo();
		await page.evaluate(() => scrollTo(0, 0));
		await shot('push-an');

		await open('zeitplaene', '/zeitplaene');

		await go('/');
		await page.getByRole('button', { name: text.services.power.start.of('Paperless') }).first().click();
		await page.locator('main .card').first().getByText(/^3 /).waitFor();
		await page.getByRole('status').filter({ hasText: 'Paperless' }).first().waitFor({ timeout: 1000 }).catch(() => undefined);
		await shot('gestartet');

		// Nothing in the way of an update
		await page.goto(`${base}/`, { waitUntil: 'networkidle' });
		await Promise.all([page.waitForResponse((response) => response.url().endsWith('/demo')), page.locator('#scenario').selectOption('healthy')]);
		await page.waitForTimeout(800);
		await context.addCookies([{ name: 'expert', value: '1', url: base }]);
		await go('/updates?art=os');
		await page.getByText(text.security.closes(11, null)).first().waitFor();
		await page.waitForTimeout(500);
		await shot('os');
		const holes = page.getByLabel(text.security.details('Grafana'));
		await holes.click();
		await page.waitForTimeout(400);
		await below(holes, 'li');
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
		await page.getByRole('button', { name: text.updates.start }).click();
		const running = page.getByRole('region', { name: text.updates.run.active });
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
		const result = page.getByRole('region', { name: text.updates.run.last });
		await result.waitFor();
		await page.waitForTimeout(500);
		await below(result, 'section');
		await shot('fertig');

		console.log(language, name, Object.keys(screens).length, 'screens');
		return [name, screens];
	} finally {
		await browser.close();
		server.kill();
	}
}

/** The picture that others see when someone shares the link */
async function takePreview(language) {
	const folder = language === FALLBACK ? site : join(site, language);
	const browser = await webkit.launch();
	try {
		const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: 'light', locale: languages[language].locale });
		await page.goto(pathToFileURL(join(folder, 'index.html')).href, { waitUntil: 'load' });
		await page.addStyleTag({ content: '.top nav, .top .btn, .lang, .intro > div, .bar, .spot { display: none !important } .intro { grid-template-columns: 1fr } h1 { max-width: 760px }' });
		await page.waitForTimeout(1000);
		await page.screenshot({ path: join(folder, 'vorschau.png') });
	} finally {
		await browser.close();
	}
}

const pages = Object.keys(languages).filter((id) => existsSync(join(site, 'texts', `${id}.js`)));
const wanted = process.argv.length > 2 ? process.argv.slice(2) : pages;
try {
	await Promise.all(
		wanted.map(async (language) => {
			if (!pages.includes(language)) throw new Error(`No page in "${language}"`);
			rmSync(join(site, 'bilder', language), { recursive: true, force: true });
			const first = 4401 + pages.indexOf(language) * variants.length;
			const all = Object.fromEntries(await Promise.all(variants.map((variant, index) => take(language, variant, first + index))));
			mkdirSync(join(site, 'screens'), { recursive: true });
			writeFileSync(join(site, 'screens', `${language}.js`), `// Written by app/scripts/website-shots.mjs\nwindow.SCREENS = ${JSON.stringify(all)};\n`);
			await takePreview(language);
		})
	);
} finally {
	rmSync(temp, { recursive: true, force: true });
}
