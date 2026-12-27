/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck A tool for the Mac, not part of the app
// Makes the pictures of the README from the demo, for every language of the app or only for the ones given.
// sharp writes the WebP files. Only this script needs it, so it is not a dependency:
// npm run build && npm install --no-save sharp && node scripts/readme-shots.mjs [en] [still]
// "still" leaves the animation as it is.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { devices, webkit } from '@playwright/test';
import { languages } from '../src/lib/i18n/index.ts';

const sharp = createRequire(import.meta.url)('sharp');
const app = fileURLToPath(new URL('..', import.meta.url));
const temp = mkdtempSync(join(tmpdir(), 'readme-shots-'));
const hideDemo = 'form:has(#scenario) { display: none !important }';
const hideBars = `${hideDemo} nav.fixed, [class*="fixed inset-x-0 bottom-0"] { display: none !important }`;
const phone = { deviceScaleFactor: 2.5, isMobile: true, hasTouch: true, userAgent: devices['iPhone 15'].userAgent };
/** A time zone in which it is about 14:00 now, so that the backups of the demo are from today */
const ahead = 14 - new Date().getUTCHours();
const timezoneId = `Etc/GMT${ahead < 0 ? '+' : '-'}${Math.abs(ahead)}`;

/** Title and line on the tiles. A new language needs its own entry. */
const words = {
	de: {
		uebersicht: ['Übersicht', 'Was ausgefallen ist, steht ganz oben.'],
		backups: ['Backups', 'Welches fehlt, zu alt ist oder fehlschlug.'],
		zeitplaene: ['Zeitpläne mit Verlauf', 'Hier jeden Sonntag um 4 Uhr, mit Snapshot.'],
		speicher: ['Speicher', 'Wann eine Platte voll ist.'],
		cve: ['Sicherheitslücken im Blick', 'Welche Lücken ein OS-Update schließt und welche schon ausgenutzt werden.']
	},
	en: {
		uebersicht: ['Overview', 'What is down is at the very top.'],
		backups: ['Backups', 'Which one is missing, too old or failed.'],
		zeitplaene: ['Schedules with history', 'Here every Sunday at 4 am, with snapshot.'],
		speicher: ['Storage', 'When a disk will be full.'],
		cve: ['Vulnerabilities at a glance', 'Which ones an OS update fixes and which are already exploited.']
	}
};
/** The tiles and the cut-outs on them */
const tiles = { uebersicht: ['uebersicht'], backups: ['backups'], zeitplaene: ['verlauf'], speicher: ['speicher', 'pool'] };

/** Runs the demo, signs in and gives the work a way to open more windows. */
async function withDemo(browser, language, port, work) {
	const text = languages[language].texts;
	const base = `http://localhost:${port}`;
	const server = spawn('node', ['server.js'], { cwd: app, env: { ...process.env, TZ: timezoneId, DEMO: '1', PORT: String(port), DATA_DIR: join(temp, String(port)) }, stdio: 'ignore' });
	const signIn = async (options) => {
		const context = await browser.newContext({ locale: languages[language].locale, timezoneId, colorScheme: 'dark', ...options });
		await context.addCookies([{ name: 'expert', value: '1', url: base }, { name: 'language', value: language, url: base }]);
		const page = await context.newPage();
		page.setDefaultTimeout(10_000);
		await page.goto(`${base}/login`, { waitUntil: 'networkidle' });
		await page.getByLabel(text.login.name).fill('demo');
		await page.getByLabel(text.login.password).fill('demo');
		await page.getByRole('button', { name: text.login.submit }).click();
		await page.locator('#scenario').waitFor();
		await noBanner(page, text);
		return { context, page };
	};
	const open = async (page, path, css) => {
		await page.goto(base + path, { waitUntil: 'networkidle' });
		await page.addStyleTag({ content: css });
		await page.waitForTimeout(500);
	};
	try {
		for (let i = 0; i < 100; i++) {
			if (await fetch(`${base}/login`).then(() => true, () => false)) break;
			await new Promise((done) => setTimeout(done, 100));
		}
		await work({ text, signIn, open });
	} finally {
		server.kill();
	}
}
async function noBanner(page, text) {
	const later = page.getByRole('button', { name: text.general.later }).first();
	if (!(await later.isVisible())) return;
	await later.click();
	await later.waitFor({ state: 'hidden' });
}

/** Single cards of the app, and two whole screens for the devices */
const takeCards = (browser, language, port, file) =>
	withDemo(browser, language, port, async ({ text, signIn, open }) => {
		const { context } = await signIn({ viewport: { width: 390, height: 1600 }, reducedMotion: 'reduce', ...phone });
		const show = async (path, width, height, css) => {
			const page = await context.newPage();
			page.setDefaultTimeout(10_000);
			await page.setViewportSize({ width, height });
			await open(page, path, css);
			return page;
		};
		const card = async (name, path, index = 0) => (await show(path, 390, 1600, hideBars)).locator('main .card').nth(index).screenshot({ path: file(name) });
		const history = async () => {
			// The schedule of the demo runs at 4 am in this time zone
			const { page } = await signIn({ viewport: { width: 390, height: 1600 }, reducedMotion: 'reduce', ...phone, timezoneId: 'Europe/Berlin' });
			await open(page, '/zeitplaene', hideBars);
			const first = page.locator('main .card').first();
			const [box, title] = await Promise.all([first.boundingBox(), first.getByText(text.schedules.history.title, { exact: true }).boundingBox()]);
			const top = title.y - 14;
			await page.screenshot({ path: file('verlauf'), clip: { x: box.x + 1, y: top, width: box.width - 2, height: box.y + box.height - top } });
		};
		const vulnerabilities = async () => {
			const page = await show('/updates?art=os', 810, 2200, hideBars);
			await page.getByLabel(text.security.details('Grafana')).click();
			await page.waitForTimeout(400);
			const box = await page.locator('input[name=vmid][value="105"]').locator('xpath=ancestor::li[1]').boundingBox();
			await page.screenshot({ path: file('cve'), clip: { x: box.x, y: box.y, width: box.width, height: 420 } });
		};
		const mac = async () => {
			const { page } = await signIn({ viewport: { width: 1060, height: 680 }, reducedMotion: 'reduce', deviceScaleFactor: 2 });
			await open(page, '/', hideDemo);
			await page.screenshot({ path: file('mac') });
		};
		await Promise.all([
			card('uebersicht', '/'),
			card('backups', '/backups'),
			card('speicher', '/speicher'),
			card('pool', '/speicher', 2),
			history(),
			show('/dienst/104', 390, 780, hideDemo).then((page) => page.screenshot({ path: file('handy') })),
			mac(),
			vulnerabilities()
		]);
	});

/** An update from the first click to the result, as an animated picture */
async function film(browser, language, port, file, target) {
	const shots = [];
	const viewport = { width: 1100, height: 830 };
	await withDemo(browser, language, port, async ({ text, signIn, open }) => {
		const { page } = await signIn({ viewport, deviceScaleFactor: 1.5 });
		// Nothing in the way of an update
		await Promise.all([page.waitForResponse((response) => response.url().endsWith('/demo')), page.locator('#scenario').selectOption('healthy')]);
		await page.waitForTimeout(800);
		await noBanner(page, text);
		let at = [760, 560];
		const shot = async (kind) => {
			await page.evaluate(([x, y]) => {
				let pointer = document.getElementById('pointer');
				if (!pointer) {
					pointer = document.createElement('div');
					pointer.id = 'pointer';
					pointer.style.cssText = 'position:fixed;z-index:99999;pointer-events:none;width:26px;height:26px;left:0;top:0';
					pointer.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2l15 11.5-6.6.9L9 20.5z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>';
					document.body.append(pointer);
				}
				pointer.style.transform = `translate(${x - 4}px,${y - 2}px)`;
			}, at);
			const path = file(`film-${String(shots.length).padStart(3, '0')}`);
			const time = Date.now();
			await page.screenshot({ path });
			shots.push({ path, time, kind });
		};
		const middleOf = async (locator) => {
			const box = await locator.boundingBox();
			return [box.x + box.width * 0.55, box.y + box.height * 0.6];
		};
		const moveTo = async (to) => {
			const from = at;
			for (let i = 1; i <= 8; i++) {
				const eased = 0.5 - Math.cos((Math.PI * i) / 8) / 2;
				at = [from[0] + (to[0] - from[0]) * eased, from[1] + (to[1] - from[1]) * eased];
				await page.mouse.move(...at);
				await shot('move');
			}
		};
		await open(page, '/', hideDemo);
		await shot('hold');
		const link = page.getByRole('link', { name: text.menu.updates, exact: true }).first();
		await moveTo(await middleOf(link));
		await link.click();
		await page.getByRole('heading', { name: text.updates.title, level: 1 }).waitFor();
		await page.waitForTimeout(900);
		await shot('hold');
		for (const vmid of [201, 203]) {
			const box = page.locator(`input[name=vmid][value="${vmid}"]`);
			await moveTo(await middleOf(box));
			await box.check();
			await page.waitForTimeout(350);
			await shot('hold');
		}
		const start = page.getByRole('button', { name: text.updates.start });
		await moveTo(await middleOf(start));
		await start.click();
		const running = page.getByRole('region', { name: text.updates.run.active });
		await running.waitFor();
		// Out of the way of the result
		await moveTo([620, 700]);
		const end = Date.now() + 45_000;
		while ((await running.isVisible()) && Date.now() < end) {
			await shot('run');
			await page.waitForTimeout(100);
		}
		await page.waitForTimeout(600);
		await shot('end');
	});
	// The run itself plays three times as fast.
	const frames = [];
	let waited = 0;
	shots.forEach((shot, index) => {
		const fixed = { hold: index === 0 ? 1600 : 1000, move: 55, end: 3500 }[shot.kind];
		if (fixed) return frames.push({ path: shot.path, delay: fixed });
		waited += ((shots[index + 1]?.time ?? shot.time) - shot.time) / 3;
		if (waited < 100) return;
		frames.push({ path: shot.path, delay: Math.round(waited) });
		waited = 0;
	});
	const width = 1360;
	const height = Math.round((width * viewport.height) / viewport.width);
	const input = Buffer.from(`<svg width="${width}" height="${height}"><rect width="${width}" height="${height}" rx="26" fill="#fff"/></svg>`);
	const pictures = await Promise.all(frames.map(({ path }) => sharp(path).resize(width, height).composite([{ input, blend: 'dest-in' }]).png({ compressionLevel: 1 }).toBuffer()));
	await sharp(pictures, { join: { animated: true } }).webp({ quality: 80, alphaQuality: 90, loop: 0, delay: frames.map(({ delay }) => delay), effort: 4 }).toFile(target);
}

const font = readFileSync(join(app, 'scripts/figtree.woff2')).toString('base64');
/** The look of the website: plain surfaces, real cut-outs of the app */
const css = `@font-face{font-family:F;src:url(data:font/woff2;base64,${font});font-weight:300 900}
*{box-sizing:border-box;margin:0}html,body{background:transparent}body{font-family:F;color:#f4f4f4}img{display:block;width:100%}
.t{position:relative;overflow:hidden;border-radius:22px;background:#242425}.red{background:#3b2a2a}
h2{position:absolute;left:26px;top:22px;font-size:21px;font-weight:700;letter-spacing:-.015em;line-height:1.2}
.s{position:absolute;left:26px;top:50px;font-size:15.5px;line-height:1.4;color:#b9b9bc}
.c{position:absolute;left:26px;right:26px;top:92px;display:grid;gap:10px}.c img{border-radius:20px;overflow:hidden;background:#1c1c1c;box-shadow:0 0 0 1px #80808024,0 16px 36px #00000040}
.mac{position:absolute;left:30px;top:30px;width:690px;border-radius:11px;overflow:hidden;background:#2c2c2e;box-shadow:0 0 0 1px #80808040,0 16px 40px #0005}
.bar{display:flex;align-items:center;gap:6px;height:27px;padding:0 11px}.bar i{width:9px;height:9px;border-radius:50%;background:#58585d}
.bar span{margin:0 auto;translate:-20px;padding:2px 30px;border-radius:5px;background:#1b1b1c;color:#b0b0b0;font-size:10px}
.phone{position:absolute;right:30px;bottom:28px;width:196px;padding:6px;border-radius:33px;background:#17171a;box-shadow:0 16px 40px #0009,inset 0 0 0 1.5px #55555c}
.phone div{position:relative;padding:10px 0 12px;border-radius:27px;overflow:hidden;background:linear-gradient(#121212 50%,#1c1c1c 50%)}
.phone div::after{content:'';position:absolute;bottom:5px;left:34%;right:34%;height:3px;border-radius:9px;background:#f4f4f4}`;

/** Puts the cards on plain tiles and the two screens into devices. */
async function compose(browser, language, file, target) {
	const image = (name) => `<img src="data:image/png;base64,${readFileSync(file(name)).toString('base64')}">`;
	const tile = (name, cuts, width, height, kind = '') => {
		const [title, line] = words[language][name];
		return [width, height, `<div class="t ${kind}" style="width:${width}px;height:${height}px"><h2>${title}</h2><p class="s">${line}</p><div class="c">${cuts.map(image).join('')}</div></div>`];
	};
	const all = Object.fromEntries(Object.entries(tiles).map(([name, cuts]) => [`kachel-${name}`, tile(name, cuts, 410, 380)]));
	all.cve = tile('cve', ['cve'], 830, 440, 'red');
	all.geraete = [830, 530, `<div class="t" style="width:830px;height:530px"><div class="mac"><div class="bar"><i></i><i></i><i></i><span>https://192.168.1.50</span></div>${image('mac')}</div><div class="phone"><div>${image('handy')}</div></div></div>`];

	const context = await browser.newContext({ deviceScaleFactor: 2.5 });
	await Promise.all(
		Object.entries(all).map(async ([name, [width, height, html]]) => {
			const page = await context.newPage();
			await page.setViewportSize({ width, height });
			await page.setContent(`<style>${css}</style>${html}`);
			await page.evaluate(async () => {
				await document.fonts.ready;
				await Promise.all([...document.images].map((picture) => picture.decode()));
			});
			await page.waitForTimeout(200);
			await sharp(await page.screenshot({ omitBackground: true })).webp({ quality: 88, alphaQuality: 100, smartSubsample: true }).toFile(join(target, `${name}.webp`));
		})
	);
}

const given = process.argv.slice(2).filter((word) => word !== 'still');
const still = process.argv.includes('still');
const wanted = given.length ? given : Object.keys(languages);
const browser = await webkit.launch();
try {
	await Promise.all(
		wanted.map(async (language, index) => {
			if (!words[language]) throw new Error(`No words for "${language}" in this script`);
			const target = join(app, '../docs/bilder/readme', language);
			const file = (name) => join(temp, `${language}-${name}.png`);
			mkdirSync(target, { recursive: true });
			await Promise.all([
				takeCards(browser, language, 4420 + index * 2, file).then(() => compose(browser, language, file, target)),
				still || film(browser, language, 4421 + index * 2, file, join(target, 'update.webp'))
			]);
			console.log(language, 'done');
		})
	);
} finally {
	await browser.close();
	rmSync(temp, { recursive: true, force: true });
}
