import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { texts } from '../../../deploy/container/texts.mjs';
import { reportTo } from '../../../deploy/container/update.mjs';
import { languages, type Language } from '../../src/lib/i18n/index.ts';
import { show } from '../../src/lib/i18n/kept.ts';
import { withLanguage } from '../../src/lib/server/language.ts';
import { notesFor, parseNotes } from '../../src/lib/release-notes.ts';
import { openDatabase } from '../../src/lib/server/db/index.ts';
import { createSelfUpdate, readReleases, readRepo } from '../../src/lib/server/services/self-update.ts';

const release = (tag_name: string, more = {}) => ({ tag_name, body: `### Neu\n\n- ${tag_name}`, draft: false, prerelease: false, ...more });

describe('Eigene Version', () => {
	let dir: string;
	let clock: number;
	let answer: () => Response;
	let builds: Record<string, string>;
	const own = 'a'.repeat(64);
	/** Only the question for the list. The checksums of the helpers are answered here. */
	const load = vi.fn(() => Promise.resolve(answer()));
	const web = ((url: string) => {
		const version = /download\/v([^/]+)\/helper\.sha256$/.exec(url)?.[1];
		return version ? Promise.resolve(new Response(builds[version] ?? '', { status: builds[version] ? 200 : 404 })) : (load as unknown as typeof fetch)(url, {});
	}) as typeof fetch;
	const file = (name: string) => join(dir, name);
	const setup = (version = '0.6.3', helperBuild: string | null = own) =>
		createSelfUpdate({ db, version, helperBuild, repo: 'a/b', requestFile: file('request'), betaFile: file('beta'), statusFile: file('status'), unitFile: file('unit'), load: web, now: () => clock });
	let db: ReturnType<typeof openDatabase>;
	const status = (value: object) => writeFileSync(file('status'), JSON.stringify(value));

	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), 'pm-version-'));
		clock = Math.floor(Date.now() / 1000);
		db = openDatabase(':memory:');
		load.mockClear();
		builds = {};
		answer = () => Response.json([release('v0.6.3'), release('v0.7.0'), release('v0.10.0')]);
		writeFileSync(file('unit'), '');
	});
	afterEach(() => rmSync(dir, { recursive: true, force: true }));

	it('fragt GitHub nur einmal am Tag, auch nach einem Neustart', async () => {
		expect(await setup().check()).toBeNull();
		clock += 86_000;
		await setup().check();
		expect(load).toHaveBeenCalledTimes(1);
		expect(load).toHaveBeenCalledWith('https://api.github.com/repos/a/b/releases?per_page=50', expect.anything());
		clock += 500;
		await setup().check();
		expect(load).toHaveBeenCalledTimes(2);
		// The button does not wait for the next day, but does not flood GitHub either.
		await setup().check(true);
		expect(load).toHaveBeenCalledTimes(2);
		clock += 31;
		await setup().check(true);
		expect(load).toHaveBeenCalledTimes(3);
	});
	it('zeigt alle neueren Versionen, bis der Nutzer „Später“ sagt', async () => {
		const own = setup();
		expect(own.view()).toMatchObject({ newer: [], checkedAt: null, run: null });
		await own.check();
		expect(own.view()).toMatchObject({ version: '0.6.3', later: false, checkedAt: clock, newer: [{ version: '0.10.0' }, { version: '0.7.0' }] });
		own.postpone();
		expect(setup().view().later).toBe(true);
		answer = () => Response.json([release('v0.11.0')]);
		clock += 90_000;
		await own.check();
		expect(own.view().later).toBe(false);
		expect(setup('0.11.0').view()).toMatchObject({ newer: [], later: false });
	});
	it('behält bei einem Fehler, was es weiß, und fragt nicht dauernd', async () => {
		const own = setup();
		await own.check();
		clock += 90_000;
		for (const bad of [() => new Response('', { status: 403 }), () => new Response('<html>'), () => { throw new Error('offline'); }]) {
			answer = bad;
			expect(show((await own.check(true))!)).toMatch(/nicht erreichbar/);
		}
		load.mockClear();
		expect(await own.check()).toBeNull();
		expect(load).not.toHaveBeenCalled();
		expect(own.view().newer).toHaveLength(2);
	});
	it('lässt Entwürfe und seltsame Namen weg', () => {
		const list = [release('v1.0.0', { draft: true }), release('v1.0.1', { prerelease: true }), release('../../etc'), release('v1.0.0-beta'), release('v1.0.0-beta.0'), release('v1.0.0-rc.1'), release('v0.9.0', { body: null }), {}];
		expect(readReleases(JSON.stringify(list))).toEqual([{ version: '0.9.0', notes: '', helperBuild: null }]);
		expect(() => readReleases('{}')).toThrow();
	});
	it('zeigt Betas nur, wenn sie eingeschaltet sind', async () => {
		const versions = (self = setup()) => self.view().newer.map(({ version }) => version);
		// The mark is missing on one of them, but its name is enough.
		answer = () => Response.json([release('v0.7.0'), release('v0.8.0-beta.2', { prerelease: true }), release('v0.8.0-beta.10', { prerelease: true }), release('v0.8.0-beta.1')]);
		await setup().check();
		expect(setup().view().beta).toBe(false);
		expect(versions()).toEqual(['0.7.0']);
		setup().setBeta(true);
		// Kept across a restart, and nothing in the file that the service would have to trust
		expect(setup().view().beta).toBe(true);
		expect(readFileSync(file('beta'), 'utf8')).toBe('');
		expect(versions()).toEqual(['0.8.0-beta.10', '0.8.0-beta.2', '0.8.0-beta.1', '0.7.0']);
		expect(versions(setup('0.8.0-beta.2'))).toEqual(['0.8.0-beta.10']);
		setup().setBeta(false);
		setup().setBeta(false);
		// Switched off again, a beta stays until there is something newer.
		expect(versions(setup('0.8.0-beta.2'))).toEqual([]);
		expect(() => setup('0.8.0-beta.2').start()).toThrow(/keine neuere/);
	});
	it('führt von einer Beta zur fertigen Version, mit oder ohne Schalter', async () => {
		answer = () => Response.json([release('v0.8.0'), release('v0.8.0-beta.1', { prerelease: true }), release('v0.8.0-beta.2', { prerelease: true })]);
		await setup().check();
		for (const on of [true, false]) {
			setup().setBeta(on);
			for (const from of ['0.7.0', '0.8.0-beta.1']) expect(setup(from).view().newer.map(({ version }) => version)).toEqual(['0.8.0']);
			expect(setup('0.8.0').view().newer).toEqual([]);
		}
	});
	it('markiert genau die Versionen, die einen neuen Agent mitbringen', async () => {
		const marks = (self = setup()) => Object.fromEntries(self.view().newer.map(({ version, helper }) => [version, helper]));
		answer = () => Response.json(['v0.7.0', 'v0.7.1', 'v0.8.0', 'v0.8.1'].map((tag) => release(tag)));
		// Nothing is known about 0.8.0, so the change shows with the next one.
		builds = { '0.7.0': own, '0.7.1': `${'b'.repeat(64)}\n`, '0.8.1': 'c'.repeat(64) };
		await setup().check();
		expect(marks()).toEqual({ '0.7.0': false, '0.7.1': true, '0.8.0': false, '0.8.1': true });
		expect(marks(setup('0.7.1', 'b'.repeat(64)))).toEqual({ '0.8.0': false, '0.8.1': true });
		// Without helpers there is nothing to do.
		expect(marks(setup('0.6.3', null))).toEqual({ '0.7.0': false, '0.7.1': false, '0.8.0': false, '0.8.1': false });
		builds = { '0.8.0': 'b'.repeat(64) };
		clock += 90_000;
		await setup().check();
		expect(marks()).toEqual({ '0.7.0': false, '0.7.1': true, '0.8.0': false, '0.8.1': true });
	});
	it('bittet nur um das Update und folgt dann dem Systemdienst', async () => {
		const own = setup();
		expect(() => own.start()).toThrow(/keine neuere/);
		await own.check();
		status({ state: 'failed', message: 'alt', at: clock - 500 });
		own.start();
		// The wish carries no version and nothing else that the service would have to trust.
		expect(readFileSync(file('request'), 'utf8')).toBe('');
		expect(own.view().run).toMatchObject({ state: 'waiting' });
		expect(() => own.start()).toThrow(/läuft bereits/);
		// The service takes both files away first.
		rmSync(file('request'));
		rmSync(file('status'));
		expect(own.view().run).toMatchObject({ state: 'waiting' });
		const report = reportTo(file('status'));
		report('running', { step: 'download' });
		report('running', { to: '0.10.0' });
		expect(own.view().run).toMatchObject({ state: 'running', step: 'download', to: '0.10.0' });
		expect(statSync(file('status')).mode & 0o777).toBe(0o644);
		report('running', { step: 'verify' });
		// The new version has to find it again after the restart.
		expect(setup('0.10.0').view().run).toMatchObject({ state: 'running', step: 'verify' });
		report('done', {});
		expect(setup('0.10.0').view().run).toMatchObject({ state: 'done', to: '0.10.0' });
	});
	it('sagt, wenn der Dienst nicht startet oder mittendrin aufhört', async () => {
		const own = setup();
		await own.check();
		own.start();
		// A little more than the limit, because the file gets the real time.
		clock += 70;
		expect(own.view().run).toMatchObject({ state: 'failed', message: expect.stringContaining('nicht gestartet') });
		// It can be tried again, and the time counts from then on.
		utimesSync(file('request'), clock - 500, clock - 500);
		clock = Math.floor(Date.now() / 1000);
		own.start();
		expect(own.view().run).toMatchObject({ state: 'waiting' });
		rmSync(file('request'));
		status({ state: 'running', step: 'backup', at: clock - 1000 });
		expect(own.view().run).toMatchObject({ state: 'failed', step: 'backup', message: expect.stringContaining('unterbrochen') });
		status({ state: 'failed', step: 'back', to: '0.10.0', message: 'Version 0.6.3 läuft wieder.', at: clock });
		expect(own.view().run).toMatchObject({ state: 'failed', message: 'Version 0.6.3 läuft wieder.' });
		writeFileSync(file('status'), 'kaputt');
		expect(own.view().run).toMatchObject({ state: 'waiting' });
	});
	it('verweist ohne Systemdienst auf die Konsole', async () => {
		rmSync(file('unit'));
		const own = setup();
		await own.check();
		expect(own.view().canStart).toBe(false);
		expect(() => own.start()).toThrow(/Konsole/);
		expect(existsSync(file('request'))).toBe(false);
	});
	it('kennt sein Projekt', () => {
		expect(readRepo(dir)).toBe('rickifritti/ProxmoxManager');
		writeFileSync(file('REPO'), 'jemand/projekt\n');
		expect(readRepo(dir)).toBe('jemand/projekt');
		writeFileSync(file('REPO'), '../../x/y');
		expect(readRepo(dir)).toBe('rickifritti/ProxmoxManager');
	});
	it('liest die Änderungen als Text, nie als HTML', () => {
		expect(parseNotes('### Neu\n\n- **Fett:** mit `code` und [Link](https://x.y)\n\nNur <b>Text</b>')).toEqual([
			{ kind: 'title', parts: [{ text: 'Neu' }] },
			{ kind: 'item', parts: [{ text: 'Fett:', style: 'bold' }, { text: ' mit ' }, { text: 'code', style: 'code' }, { text: ' und Link' }] },
			{ kind: 'text', parts: [{ text: 'Nur <b>Text</b>' }] }
		]);
	});
	it('zeigt nur den Teil in der eigenen Sprache', () => {
		// GitHub may send both kinds of line ends.
		for (const end of ['\n', '\r\n']) {
			const text = ['### English', '', '#### New', '- One', '', '### Deutsch', '', '#### Neu', '- Eins', '', '### Klingonisch', '- wa’'].join(end);
			expect(parseNotes(notesFor(text, 'en'))).toEqual([{ kind: 'title', parts: [{ text: 'New' }] }, { kind: 'item', parts: [{ text: 'One' }] }]);
			expect(parseNotes(notesFor(text, 'de'))).toEqual([{ kind: 'title', parts: [{ text: 'Neu' }] }, { kind: 'item', parts: [{ text: 'Eins' }] }]);
		}
		expect(notesFor('### English\n- One', 'de')).toBe('- One');
		// From before v1.1.0
		expect(notesFor('Text\n\n### Neu\n- Eins', 'en')).toBe('Text\n\n### Neu\n- Eins');
	});
	it('zeigt die Meldungen des Systemdienstes in der eigenen Sprache', () => {
		const shown = (language: Language) => withLanguage(language, () => setup().view().run?.message);
		status({ state: 'failed', message: { text: ['version', 'container', 'back'], values: ['1.1.0', { text: ['version', 'container', 'answer'], values: ['500'] }] }, at: clock });
		expect(shown('en')).toBe('The update failed, version 1.1.0 is running again. Cause: response 500. For details: journalctl -u proxmoxmanager -n 50');
		expect(shown('de')).toContain('Version 1.1.0 läuft wieder. Ursache: Antwort 500.');
		// What a command says stays as it is.
		status({ state: 'failed', message: 'Command failed: tar', at: clock });
		expect(shown('en')).toBe('Command failed: tar');
	});
	it('nennt Probleme in der Konsole genauso wie in der App', () => {
		expect(Object.keys(texts).sort()).toEqual(Object.keys(languages).sort());
		const filled = (all: object) => Object.fromEntries(Object.entries(all).map(([key, text]) => [key, typeof text === 'function' ? (text as (...values: string[]) => string)('x1', 'x2') : (text as string)]));
		for (const id of Object.keys(languages) as Language[]) expect(filled(texts[id].problems)).toEqual(filled(languages[id].texts.version.container));
	});

});
