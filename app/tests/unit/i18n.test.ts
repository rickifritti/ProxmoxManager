import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatDay, formatMoment, formatPercent, formatShortDate } from '../../src/lib/format.ts';
import { FALLBACK, languages, listed, pickLanguage, t, toLanguage, type Language } from '../../src/lib/i18n/index.ts';
import { pluralOf } from '../../src/lib/i18n/plural.ts';
import { buildEntries, search } from '../../src/lib/search.ts';
import { inBackground, withLanguage } from '../../src/lib/server/language.ts';
import { problemsText } from '../../src/lib/server/services/health.ts';

const ids = Object.keys(languages) as Language[];

/** Every text with its path, for example "menu.updates" */
function flat(value: unknown, path = ''): [string, unknown][] {
	return typeof value === 'object' && value !== null
		? Object.entries(value).flatMap(([key, entry]) => flat(entry, path ? `${path}.${key}` : key))
		: [[path, value]];
}

describe('Wahl der Sprache', () => {
	it.each([
		['en', 'de-DE,de;q=0.9', 'en'],
		[undefined, 'de-AT,de;q=0.9,en;q=0.8', 'de'],
		[undefined, 'en-US,en;q=0.9', 'en'],
		[undefined, 'en;q=0.5, de;q=0.9', 'de'],
		[undefined, 'fr-FR,fr;q=0.9,de;q=0.5', 'de'],
		['auto', 'de', 'de'],
		['<script>', 'de', 'de'],
		[undefined, 'de;q=0, en', 'en'],
		[undefined, 'fr', FALLBACK],
		[undefined, '*', FALLBACK],
		[undefined, null, FALLBACK]
	])('Cookie %s, Browser %s: %s', (cookie, header, expected) => {
		expect(pickLanguage(cookie, header)).toBe(expected);
	});
	it('erkennt nur bekannte Sprachen', () => {
		expect(toLanguage('EN-gb')).toBe('en');
		expect(toLanguage('constructor')).toBeNull();
		expect(toLanguage('')).toBeNull();
	});
});

describe('Texte', () => {
	it.each(ids)('%s ist vollständig und nirgends leer', (id) => {
		const [own, reference] = [flat(languages[id].texts), flat(languages.de.texts)];
		expect(own.map(([path]) => path).sort()).toEqual(reference.map(([path]) => path).sort());
		for (const [path, text] of own) if (typeof text !== 'function') expect(text, path).toMatch(/\S/);
	});
	it.each(ids)('%s ist eine Sprache, die der Browser kennt', (id) => {
		expect(Intl.DateTimeFormat.supportedLocalesOf(languages[id].locale)).toHaveLength(1);
	});
	it('nur das Verzeichnis kennt einzelne Sprachen', () => {
		const files = readdirSync('src', { recursive: true, encoding: 'utf-8' }).filter((file) => /\.(ts|svelte)$/.test(file) && !file.startsWith('lib/i18n/'));
		const fixed = files.filter((file) => /'(de|en)-[A-Z]{2}'|language\(\) ===|localeCompare\([^)]*'de'/.test(readFileSync(`src/${file}`, 'utf-8')));
		// Both only calculate with time zones. Nobody sees the result.
		expect(fixed.sort()).toEqual(['lib/schedules.ts', 'lib/server/services/input.ts']);
	});
	it('kennt auch Sprachen mit mehr als zwei Formen', () => {
		const plural = pluralOf('pl');
		const forms = { one: 'usługa', few: 'usługi', many: 'usług', other: 'usługi' };
		expect([1, 3, 5, 22].map((count) => plural(count, forms))).toEqual(['usługa', 'usługi', 'usług', 'usługi']);
	});
});

describe('Jede Anfrage hat ihre Sprache', () => {
	it('auch wenn mehrere gleichzeitig laufen', async () => {
		const ask = (id: Language, ms: number) =>
			withLanguage(id, async () => {
				await new Promise((resolve) => setTimeout(resolve, ms));
				return problemsText([201, 202]);
			});
		expect(await Promise.all([ask('en', 20), ask('de', 5), ask('en', 1)])).toEqual(['2 services need you', '2 Dienste brauchen dich', '2 services need you']);
	});
	it('Hintergrundarbeit übernimmt sie nicht', () => {
		expect(withLanguage('en', () => inBackground(() => t().menu.overview))).toBe('Übersicht');
		expect(t().menu.overview).toBe('Übersicht');
	});
});

describe('Englisch', () => {
	const english = <T>(run: () => T) => withLanguage('en', run);
	const at = new Date(2025, 11, 24, 17, 5).getTime() / 1000;
	it('schreibt Zahlen, Daten und Listen englisch', () => {
		expect(english(() => formatPercent(0.055))).toBe('5.5%');
		expect(english(() => formatShortDate(at))).toBe('24 Dec, 17:05');
		expect(english(() => formatDay(at))).toMatch(/^Wednesday,? 24 Dec$/);
		expect(english(() => formatMoment(Date.now() / 1000))).toMatch(/^today, \d\d:\d\d$/);
		expect(english(() => listed(['a', 'b', 'c']))).toBe('a, b and c');
	});
	it('findet Seiten mit englischen Wörtern', () => {
		expect(english(() => search(buildEntries([]), 'sched')[0]?.label)).toBe('Schedules');
		expect(english(() => search(buildEntries([]), 'logout')[0]?.label)).toBe('Settings');
	});
});
