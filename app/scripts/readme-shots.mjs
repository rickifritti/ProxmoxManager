/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck A tool for the Mac, not part of the app
// Makes the pictures of the README from the demo, for every language of the app or only for the ones given.
// sharp writes the WebP files. Only this script needs it, so it is not a dependency:
// npm run build && npm install --no-save sharp && node scripts/readme-shots.mjs [en]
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

/** What stands on the pictures around the app. A new language needs its own entry. */
const words = {
	de: {
		uebersicht: ['Übersicht', 'Was dich braucht, steht oben.'],
		backups: ['Backups', 'Sofort sehen, wo eins fehlt.'],
		zeitplaene: ['Zeitpläne', 'Updates laufen von selbst.'],
		speicher: ['Speicher', 'Warnt, bevor eine Platte vollläuft.'],
		netzwerk: ['Netzwerk', 'Doppelte IPs fallen sofort auf.'],
		dienste: ['Dienste', 'Sehen, was läuft, und mit einem Klick öffnen.'],
		cve: ['Welche Lücken<br>ein Update schließt', 'Jede CVE mit Score. Markiert, wenn<br>Angreifer sie schon ausnutzen.'],
		iphone: ['Auf dem Handy<br>wie eine echte App', 'Für iPhone und Android.<br>Kein App Store nötig.']
	},
	en: {
		uebersicht: ['Overview', 'What needs you is at the top.'],
		backups: ['Backups', 'See at once where one is missing.'],
		zeitplaene: ['Schedules', 'Updates run by themselves.'],
		speicher: ['Storage', 'Warns before a disk fills up.'],
		netzwerk: ['Network', 'Duplicate IPs stand out at once.'],
		dienste: ['Services', 'See what is running, open it with one click.'],
		cve: ['See which CVEs<br>an update fixes', 'Every CVE with its score. Marked if<br>attackers already exploit it.'],
		iphone: ['On your phone<br>like a real app', 'For iPhone and Android.<br>No app store needed.']
	}
};
/** Name, app cards on it, colours of the background from top to bottom, colours of the racks far and near */
const tiles = [
	['uebersicht', ['uebersicht'], '#2a1512,#5a2c22', '#4a271f', '#2c1612'],
	['backups', ['backups'], '#0c211a,#1b4a38', '#1a4031', '#0e261d'],
	['zeitplaene', ['zeitplaene'], '#0f1a2e,#223f69', '#1f375a', '#111f36'],
	['speicher', ['speicher'], '#251a0b,#553c16', '#483314', '#2a1d0b'],
	['netzwerk', ['netzwerk-1', 'netzwerk-2'], '#0c2024,#1c484f', '#1b3f45', '#0e2529'],
	['dienste', ['dienst-1', 'dienst-2', 'dienst-3', 'dienst-4'], '#1a152c,#3b3063', '#322955', '#1c1733']
];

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

/** Single cards of the app, and two whole screens for the phones */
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
		const card = async (name, path, selector, index = 0) => (await show(path, 390, 1600, hideBars)).locator(selector).nth(index).screenshot({ path: file(name) });
		const services = async () => {
			const found = (await show('/', 480, 1600, hideBars)).locator('main article.card');
			for (const index of [0, 1, 2, 3]) await found.nth(index).screenshot({ path: file(`dienst-${index + 1}`) });
		};
		const screen = async (name, path) => (await show(path, 390, 780, hideDemo)).screenshot({ path: file(name) });
		const vulnerabilities = async () => {
			const page = await show('/updates?art=os', 700, 2200, hideBars);
			await page.getByLabel(text.security.details('Grafana')).click();
			await page.waitForTimeout(400);
			const box = await page.getByText(text.security.closes(11, null)).first().boundingBox();
			await page.screenshot({ path: file('cve'), clip: { x: box.x - 20, y: box.y - 18, width: 500, height: 400 } });
		};
		await Promise.all([
			card('uebersicht', '/', 'main .card'),
			card('backups', '/backups', 'main .card'),
			card('zeitplaene', '/zeitplaene', 'main .card'),
			card('speicher', '/speicher', 'main .card'),
			card('netzwerk-1', '/netzwerk', 'main .card'),
			card('netzwerk-2', '/netzwerk', 'main section.card', 1),
			services(),
			screen('iphone-start', '/'),
			screen('iphone-dienst', '/dienst/104'),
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

/** Two rows of server racks as the ground */
function racks(width, height, far, near, light) {
	const scale = width > 500 ? 0.72 : 1;
	const row = (heights, step, fill, opacity) =>
		Array.from({ length: Math.ceil((width + 20) / step) }, (_, i) => {
			const [x, tall] = [i * step - 10, heights[i % heights.length] * scale];
			let rack = `<rect x="${x}" y="${height - tall}" width="${step - 6}" height="${tall + 20}" rx="5" fill="${fill}"/>`;
			for (let y = height - tall + 9, k = 0; y < height; y += 13, k++) {
				const dot = x + step - 17;
				rack += `<rect x="${x + 6}" y="${y}" width="${step - 18}" height="7" rx="2" fill="#000" opacity="${opacity}"/>`;
				if (dot <= width - 8) rack += `<circle cx="${dot}" cy="${y + 3.5}" r="1.5" fill="${(i * 5 + k * 3) % 7 === 0 ? '#ffd23f' : light}" fill-opacity=".7"/>`;
			}
			return rack;
		}).join('');
	return `<svg width="${width}" height="${height}" style="position:absolute;inset:0">${row([112, 134, 96, 122, 142, 104, 128, 114, 138, 100, 126], 62, far, 0.16)}${row([58, 74, 48, 66, 82, 54, 70, 60, 78, 50, 68], 78, near, 0.22)}</svg>`;
}
const font = readFileSync(join(app, '../website/schrift/figtree.woff2')).toString('base64');
const css = `@font-face{font-family:F;src:url(data:font/woff2;base64,${font});font-weight:300 900}
*{box-sizing:border-box;margin:0}html,body{background:transparent}body{font-family:F;color:#fff}
.t{position:relative;overflow:hidden;border-radius:24px}.t::after{content:'';position:absolute;inset:0;border-radius:24px;box-shadow:inset 0 0 0 1px #ffffff26}
h2{position:absolute;left:26px;top:22px;font-size:27px;font-weight:700;letter-spacing:-.02em;line-height:1.15}
.s{position:absolute;left:26px;top:57px;font-size:14px;font-weight:450;color:#ffffffe0}
.wide h2{left:36px;top:52px;font-size:36px;line-height:1.08}.wide .s{left:36px;top:144px;font-size:16px;line-height:1.35}
.c{position:absolute;left:26px;top:92px;width:358px;display:grid;gap:10px}.g{position:relative}
.g i{position:absolute;inset:0;border-radius:20px;overflow:hidden;box-shadow:0 10px 28px #0007}
.g i::after{content:'';position:absolute;inset:0;border-radius:20px;background:linear-gradient(160deg,#ffffff12,#ffffff03 40%,#00000026),#0000003d;box-shadow:inset 0 0 0 1px #ffffff24,inset 0 1px 0 #ffffff38}
.g i>div{position:absolute;filter:blur(11px)}.g img{position:relative;width:100%;display:block;border-radius:20px;mix-blend-mode:screen;filter:brightness(1.05) contrast(1.14)}
.p{position:absolute;width:196px;height:420px;border-radius:32px;background:#000;box-shadow:0 0 0 1px #6b7590,0 10px 34px #000a;padding:6px}
.p div{height:100%;border-radius:26px;overflow:hidden;background:#111}.p img{width:184px;margin-top:8px;display:block}`;

/** Puts the cards on coloured tiles, behind frosted glass. */
async function compose(browser, language, file, target) {
	const image = (name) => `data:image/png;base64,${readFileSync(file(name)).toString('base64')}`;
	const tile = ([title, line], width, height, colours, ground, content) =>
		[width, height, `<div class="t ${width > 500 ? 'wide' : ''}" style="width:${width}px;height:${height}px;background:linear-gradient(${colours})">${ground}<h2>${title}</h2><p class="s">${line}</p>${content}</div>`];
	const said = words[language];
	const all = Object.fromEntries(
		tiles.map(([name, cards, colours, far, near]) => [
			`kachel-${name}`,
			tile(said[name], 410, 340, colours, racks(410, 340, far, near, '#9dffc4'), `<div class="c">${cards.map((card) => `<div class="g"><i></i><img src="${image(card)}"></div>`).join('')}</div>`)
		])
	);
	all.cve = tile(said.cve, 830, 320, '#1f0c11,#511d27', racks(830, 320, '#431a22', '#270f15', '#e08a8f'),
		`<div class="g" style="position:absolute;left:386px;top:34px;width:418px;height:320px"><i></i><div style="position:absolute;inset:0;overflow:hidden;border-radius:20px;mix-blend-mode:screen"><img src="${image('cve')}" style="position:absolute;top:-11px;mix-blend-mode:normal;border-radius:0"></div></div>`);
	const iphone = (name, left, top) => `<div class="p" style="left:${left}px;top:${top}px"><div><img src="${image(name)}"></div></div>`;
	all.iphone = tile(said.iphone, 830, 320, '#071026,#26305a', racks(830, 320, '#26335a', '#131c38', '#8fd8ff'), iphone('iphone-start', 384, 28) + iphone('iphone-dienst', 602, 74));

	const context = await browser.newContext({ deviceScaleFactor: 2.5 });
	await Promise.all(
		Object.entries(all).map(async ([name, [width, height, html]]) => {
			const page = await context.newPage();
			await page.setViewportSize({ width, height });
			await page.setContent(`<style>${css}</style>${html}`);
			await page.evaluate(async () => {
				await document.fonts.ready;
				await Promise.all([...document.images].map((picture) => picture.decode()));
				// Frosted glass: a blurred copy of the background behind each card
				const ground = document.querySelector('.t');
				const outer = ground.getBoundingClientRect();
				for (const glass of document.querySelectorAll('.g i')) {
					const inner = glass.getBoundingClientRect();
					const copy = document.createElement('div');
					copy.style.cssText = `left:${outer.x - inner.x}px;top:${outer.y - inner.y}px;width:${outer.width}px;height:${outer.height}px;background:${ground.style.background}`;
					copy.append(ground.querySelector('svg').cloneNode(true));
					glass.append(copy);
				}
			});
			await page.waitForTimeout(200);
			await sharp(await page.screenshot({ omitBackground: true })).webp({ quality: 88, alphaQuality: 100, smartSubsample: true }).toFile(join(target, `${name}.webp`));
		})
	);
}

const wanted = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(languages);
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
				film(browser, language, 4421 + index * 2, file, join(target, 'update.webp'))
			]);
			console.log(language, 'done');
		})
	);
} finally {
	await browser.close();
	rmSync(temp, { recursive: true, force: true });
}
