import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openDatabase } from '../../src/lib/server/db/index.ts';
import type { HelperContainer } from '../../src/lib/server/helper/source.ts';
import { createReleases, parseScript } from '../../src/lib/server/services/releases.ts';

const script = (line: string) => `#!/usr/bin/env bash\nfunction update_script() {\n  # check_for_gh_release "alt" "a/alt"\n${line}\n}\n`;

describe('Skript lesen', () => {
	it.each([
		['  if check_for_gh_release "mealie" "mealie-recipes/mealie"; then', { app: 'mealie', repo: 'mealie-recipes/mealie', pinned: null }],
		['  if check_for_gh_release "Uptime Kuma" "louislam/uptime-kuma"; then', { app: 'uptimekuma', repo: 'louislam/uptime-kuma', pinned: null }],
		['  RELEASE="v2.4.0"\n  if check_for_gh_release "Immich" "immich-app/immich" "${RELEASE}" "each release is tested"; then', { app: 'immich', repo: 'immich-app/immich', pinned: '2.4.0' }],
		['  if check_for_gh_release "x" "a/x" "v1.2"; then', { app: 'x', repo: 'a/x', pinned: '1.2' }],
		['  RELEASE=$(curl x)\n  if check_for_gh_release "x" "a/x" "$RELEASE"; then', null],
		['  apt-get upgrade', null]
	])('%s', (line, expected) => expect(parseScript(script(line))).toEqual(expected));
});

describe('Versionsvergleich', () => {
	let db: DatabaseSync;
	let web: Record<string, string | number>;
	const load = vi.fn((url: string | URL | Request) => {
		const answer = web[String(url)] ?? 404;
		return Promise.resolve(typeof answer === 'number' ? new Response('', { status: answer }) : new Response(answer));
	});
	const SCRIPT = 'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/mealie.sh';
	const RELEASE = 'https://api.github.com/repos/mealie-recipes/mealie/releases/latest';
	const container = (change: Partial<HelperContainer> = {}): HelperContainer => ({
		vmid: 101, error: null, script: 'mealie', retired: false, versions: { mealie: '3.6.1' }, ...change
	});
	beforeEach(() => {
		db = openDatabase(':memory:');
		load.mockClear();
		web = {
			[SCRIPT]: script('if check_for_gh_release "mealie" "mealie-recipes/mealie"; then'),
			[RELEASE]: '{"tag_name":"v3.8.0"}'
		};
	});

	it('vergleicht und fragt GitHub nur einmal, auch nach einem Neustart', async () => {
		const releases = createReleases(db, load as typeof fetch);
		const [first] = await Promise.all([releases.compare(container()), releases.compare(container({ vmid: 102 }))]);
		expect(first).toEqual({ state: 'available', installed: '3.6.1', latest: '3.8.0' });
		expect(await createReleases(db, load as typeof fetch).compare(container({ versions: { mealie: '3.8.0' } }))).toEqual({ state: 'current', installed: '3.8.0' });
		expect(load).toHaveBeenCalledTimes(2);
	});
	it('sagt bei allem Unklaren „unbekannt“, nie „aktuell“', async () => {
		const state = async (change: Partial<HelperContainer> = {}) =>
			(await createReleases(openDatabase(':memory:'), load as typeof fetch).compare(container(change))).state;
		expect(await state({ versions: {} })).toBe('unknown');
		expect(await state({ error: 'x' })).toBe('unknown');
		expect(await state({ retired: true })).toBe('unknown');
		expect(await state({ script: 'gibt-es-nicht' })).toBe('unknown');
		web[RELEASE] = '{"tag_name":"nightly"}';
		expect(await state()).toBe('unknown');
		web[RELEASE] = 403;
		expect(await state()).toBe('unknown');
		web[RELEASE] = '<html>';
		expect(await state()).toBe('unknown');
	});
	it.each([
		['n8n', 'n8n', '2.50.18', 'https://registry.npmjs.org/n8n/latest', '{"version":"2.50.19"}', '2.50.19'],
		['openwebui', 'open-webui', '0.14.2', 'https://pypi.org/pypi/open-webui/json', '{"info":{"version":"0.14.3"}}', '0.14.3'],
		['apache-tika', 'apache-tika', '3.4.0', 'https://dlcdn.apache.org/tika/', '<a href="4.10.0/">x</a> <a href="4.3.0/">x</a> <a href="KEYS">x</a>', '4.10.0'],
		['openproject', 'openproject', '17.9.9', 'https://packages.openproject.com/srv/deb/opf/openproject/stable/17/debian/dists/12/main/binary-amd64/Packages', 'Version: 17.9.12-1.a.debian12\nVersion: 17.9.2-1.b.debian12\n', '17.9.12']
	])('fragt für %s dort, wo auch das Update herkommt', async (name, app, installed, url, body, latest) => {
		web = { [url]: body };
		const compare = (versions: Record<string, string>) => createReleases(db, load as typeof fetch).compare(container({ script: name, versions }));
		expect(await compare({ [app]: installed })).toEqual({ state: 'available', installed, latest });
		expect(await compare({ [app]: latest })).toEqual({ state: 'current', installed: latest });
		expect((await compare({ 'ollama-com': '0.1.0' })).state).toBe('unknown');
		expect(load).toHaveBeenCalledTimes(1);
	});
	it('baut keine Adressen aus fremden Namen', async () => {
		for (const name of ['../../x', 'a/b', '', 'x?y', '..']) {
			expect((await createReleases(db, load as typeof fetch).compare(container({ script: name }))).state).toBe('unknown');
		}
		expect(load).not.toHaveBeenCalled();
	});
	it('fragt nach einem Fehler nicht sofort wieder', async () => {
		web[RELEASE] = 429;
		const releases = createReleases(db, load as typeof fetch);
		await releases.compare(container());
		await releases.compare(container());
		expect(load).toHaveBeenCalledTimes(2);
	});
	it('schickt nichts über den Nutzer mit', async () => {
		await createReleases(db, load as typeof fetch).compare(container());
		const headers = (load.mock.calls as unknown as [string, RequestInit][]).map(([, init]) => init.headers);
		for (const entry of headers) expect(Object.keys(entry as object).sort()).toEqual(['accept', 'user-agent']);
	});
});
