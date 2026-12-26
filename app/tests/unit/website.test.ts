import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { FALLBACK, languageList } from '../../src/lib/i18n/index.ts';

const SITE = resolve('../website');
const read = (file: string) => readFileSync(resolve(SITE, file), 'utf8');
const load = (file: string) => {
	const window: Record<string, unknown> = {};
	runInNewContext(read(file), { window });
	return window;
};
type Screens = Record<string, Record<string, unknown[][]>>;

/** The website can have fewer languages than the app. */
const pages = languageList.map(({ id }) => id).filter((id) => existsSync(resolve(SITE, `texts/${id}.js`)));
const page = (id: string) => read(id === FALLBACK ? 'index.html' : `${id}/index.html`);
/** Names of everything in an object, without the texts */
const shape = (value: unknown): unknown =>
	Array.isArray(value) ? value.map(shape) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, part]) => [key, shape(part)])) : typeof value;
/** The guided ways: on which screen, what to click there */
const ways = read('app.js').match(/Guided ways[\s\S]*?\}\)\.map/)?.[0] ?? '';
const steps = [...ways.matchAll(/\['([\w-]+)', '(\w+)'\]/g)].map(([, screen, key]) => ({ screen: screen!, key: key! }));

describe('website', () => {
	it('has a page in the fallback language and finds the guided ways', () => {
		expect(pages).toContain(FALLBACK);
		expect(steps.length).toBe(11);
	});

	it.each(pages)('%s: the page has the same parts as the others and links to all of them', (id) => {
		const ids = (html: string) => [...html.matchAll(/\sid="([^"]+)"/g)].map(([, name]) => name);
		expect(page(id)).toContain(`<html lang="${id}"`);
		expect(ids(page(id))).toEqual(ids(page(FALLBACK)));
		const alternates = [...page(id).matchAll(/rel="alternate" hreflang="([^"]+)"/g)].map(([, name]) => name);
		expect(alternates.sort()).toEqual([...pages, 'x-default'].sort());
		const links = [...page(id).matchAll(/class="lang"[^>]*hreflang="([^"]+)"/g)].map(([, name]) => name);
		expect(links.sort()).toEqual(pages.filter((other) => other !== id).sort());
	});

	it.each(pages)('%s: all texts are there', (id) => {
		expect(shape(load(`texts/${id}.js`))).toEqual(shape(load(`texts/${FALLBACK}.js`)));
	});

	it.each(pages)('%s: every screen has a picture, and the guided ways can be clicked', (id) => {
		const screens = load(`screens/${id}.js`).SCREENS as Screens;
		expect(Object.keys(screens)).toHaveLength(4);
		for (const [variant, all] of Object.entries(screens)) {
			const missing = Object.keys(all).filter((screen) => screen !== 'cuts' && !existsSync(resolve(SITE, 'bilder', id, variant, `${screen}.avif`)));
			expect(missing).toEqual([]);
			const lost = steps.filter(({ screen, key }) => !all[screen]?.some((place) => place[6] === key));
			expect(lost, variant).toEqual([]);
		}
	});
});
