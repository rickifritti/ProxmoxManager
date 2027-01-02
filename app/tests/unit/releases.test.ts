import { readFileSync } from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openDatabase } from '../../src/lib/server/db/index.ts';
import type { HelperContainer } from '../../src/lib/server/helper/source.ts';
import { packagedScripts, packagesOf } from '../../src/lib/server/services/known-scripts.ts';
import { createReleases, showInfo, type KeptInfo } from '../../src/lib/server/services/releases.ts';
import { cautionFor } from '../../src/lib/server/services/script-cautions.ts';
import { parseScript } from '../../src/lib/server/services/script-source.ts';
import { compareVersions, highestVersion, isUpToDate, packageVersions, shortVersion } from '../../src/lib/server/services/script-versions.ts';

const script = (line: string) => `#!/usr/bin/env bash\nfunction update_script() {\n  # check_for_gh_release "alt" "a/alt"\n${line}\n}\n`;
const gitHub = (app: string, repo: string, more = {}) => expect.objectContaining({ kind: 'release', forge: 'github', app, repo, pinned: null, ...more });

describe('Skript lesen', () => {
	it.each([
		['mealie', '  if check_for_gh_release "mealie" "mealie-recipes/mealie"; then', gitHub('mealie', 'mealie-recipes/mealie')],
		['uptimekuma', '  if check_for_gh_release "Uptime Kuma" "louislam/uptime-kuma"; then', gitHub('uptimekuma', 'louislam/uptime-kuma')],
		['immich', '  RELEASE="v2.4.0"\n  if check_for_gh_release "Immich" "immich-app/immich" "${RELEASE}" "each release is tested"; then', gitHub('immich', 'immich-app/immich', { pinned: 'v2.4.0' })],
		['forgejo', '  if check_for_codeberg_release "forgejo" "forgejo/forgejo"; then', expect.objectContaining({ forge: 'codeberg', repo: 'forgejo/forgejo' })]
	])('%s', (name, line, expected) => expect(parseScript(name, script(line))).toMatchObject({ sources: [expected], byHand: null }));

	it('nimmt die App und nicht das Hilfsprogramm, das im selben Skript steht', () => {
		const lines = '  if check_for_gh_release "geoipupdate" "maxmind/geoipupdate"; then\n  :; fi\n  if check_for_gh_release "authentik" "goauthentik/authentik"; then';
		expect(parseScript('authentik', script(lines)).sources.map((source) => source.repo)).toEqual(['goauthentik/authentik']);
	});
	it('zählt ein Hilfsprogramm allein nicht als App', () => {
		expect(parseScript('odoo', script('  if check_for_gh_release "pdfkiln" "a/pdfkiln"; then')).sources).toEqual([]);
		expect(parseScript('grafana', script('  apt-get upgrade')).sources).toEqual([]);
	});
	it('kennt beide Wege, wenn die Version davon abhängt, was installiert ist', () => {
		const lines = '  RELEASE=""\n  if ! grep -q x /opt/x; then\n    RELEASE="v1.15.1"\n  fi\n  if check_for_gh_release "tududi" "chrisvel/tududi" "${RELEASE}" "x"; then';
		expect(parseScript('tududi', script(lines)).sources).toEqual([gitHub('tududi', 'chrisvel/tududi'), gitHub('tududi', 'chrisvel/tududi', { pinned: 'v1.15.1' })]);
		expect(parseScript('x', script('  RELEASE=""\n  RELEASE=$(curl y)\n  if check_for_gh_release "x" "a/x" "$RELEASE"; then')).sources).toEqual([]);
	});
	it('erkennt, wenn das Update anhalten kann, weil es Antworten braucht', () => {
		const line = '  if check_for_gh_release "vikunja" "go-vikunja/vikunja"; then';
		expect(parseScript('vikunja', script(`${line}\n  exit 75`)).stops).toBe(true);
		expect(parseScript('vikunja', script(line)).stops).toBe(false);
	});
	it('erkennt, wenn es keinen Update-Befehl gibt', () => {
		const message = (text: string) => parseScript('adguard', `#!/usr/bin/env bash\nfunction update_script() {\n  msg_error "${text}"\n  exit\n}\n`).byHand;
		expect(message('Adguard Home can only be updated via the user interface.')).toBe('web');
		expect(message('To update Frigate, create a new container and transfer your configuration.')).toBe('new');
		expect(message('No AdGuard Installation Found!')).toBeNull();
	});
});

describe('Versionen', () => {
	it('sortiert wie der Update-Befehl, auch mit Vorabversionen', () => {
		expect(highestVersion(['1.9.0', '1.10.0', '1.2.0'])).toBe('1.10.0');
		expect(compareVersions('2.0.0', '2.0.0-rc.1')).toBeGreaterThan(0);
		expect(isUpToDate('2.0.1', '2.0.0')).toBe(true);
		expect(isUpToDate('1.9.9', '2.0.0')).toBe(false);
	});
	it('zeigt Versionen ohne Beiwerk', () => {
		expect(shortVersion('release-5.0.0')).toBe('5.0.0');
		expect(packageVersions('1:10.11.3+deb13', '1:10.11.4+deb13')).toEqual(['10.11.3', '10.11.4']);
	});
});

describe('Versionsvergleich', () => {
	let db: DatabaseSync;
	let web: Record<string, string | number>;
	const load = vi.fn((url: string | URL | Request) => {
		const answer = web[String(url)] ?? 404;
		return Promise.resolve(typeof answer === 'number' ? new Response('', { status: answer }) : new Response(answer));
	});
	const at = (name: string, repo = 'ProxmoxVE') => `https://raw.githubusercontent.com/community-scripts/${repo}/main/ct/${name}.sh`;
	const SCRIPT = at('mealie');
	const RELEASE = 'https://api.github.com/repos/mealie-recipes/mealie/releases/latest';
	const container = (change: Partial<HelperContainer> = {}): HelperContainer => ({
		vmid: 101, error: null, script: 'mealie', retired: false, versions: { mealie: '3.6.1' }, os: 'debian', packages: {}, ...change
	});
	const ask = (change: Partial<HelperContainer> = {}) => createReleases(db, load as typeof fetch).compare(container(change));
	const shown = async (change: Partial<HelperContainer>) => showInfo((await ask(change)) as Exclude<KeptInfo, { state: 'packages' }>);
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
		expect(await ask({ versions: { mealie: '3.8.0' } })).toEqual({ state: 'current', installed: '3.8.0' });
		expect(load).toHaveBeenCalledTimes(2);
	});
	it('sagt bei allem Unklaren „unbekannt“, nie „aktuell“', async () => {
		const state = async (change: Partial<HelperContainer> = {}) => {
			db = openDatabase(':memory:');
			return (await ask(change)).state;
		};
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
	it('nimmt nach einem unfertigen Update die Version, die noch läuft', async () => {
		expect(await ask({ versions: { mealie: '3.8.0', 'mealie.pending': '3.6.1' } })).toMatchObject({ state: 'available', installed: '3.6.1' });
	});
	it('findet auch Skripte, die noch im Projekt für neue Skripte liegen', async () => {
		web = { [at('penpot', 'DevScripts')]: script('if check_for_gh_release "penpot" "penpot/penpot"; then'), 'https://api.github.com/repos/penpot/penpot/releases/latest': '{"tag_name":"2.9.0"}' };
		expect(await ask({ script: 'penpot', versions: { penpot: '2.8.0' } })).toEqual({ state: 'available', installed: '2.8.0', latest: '2.9.0' });
	});
	it('fragt die Website, wenn GitHub zu viele Anfragen zählt', async () => {
		web[RELEASE] = 403;
		const limited = vi.fn(async (url: string | URL | Request) =>
			String(url) === 'https://github.com/mealie-recipes/mealie/releases/latest'
				? new Response(null, { status: 302, headers: { location: 'https://github.com/mealie-recipes/mealie/releases/tag/v3.8.0' } })
				: load(url)
		);
		expect(await createReleases(db, limited as typeof fetch).compare(container())).toMatchObject({ state: 'available', latest: '3.8.0' });
	});
	it('sagt bei AdGuard, dass man es in der Weboberfläche aktualisiert, und nennt trotzdem die Version', async () => {
		web = {
			[at('adguard')]: 'function update_script() {\n  msg_error "Adguard Home can only be updated via the user interface."\n  exit\n}\n',
			'https://api.github.com/repos/AdguardTeam/AdGuardHome/releases/latest': '{"tag_name":"v0.107.71"}'
		};
		expect(await shown({ script: 'adguard', versions: { adguard: '0.107.69' } })).toEqual({ state: 'unknown', byHand: 'available', reason: 'Version 0.107.71 ist verfügbar, installiert ist 0.107.69. Diese App aktualisierst du in ihrer Weboberfläche.' });
		expect(await shown({ script: 'adguard', versions: { adguard: '0.107.71' } })).toMatchObject({ state: 'unknown', byHand: 'current' });
		// A helper from before does not know the version.
		expect(await shown({ script: 'adguard', versions: {}, os: null, packages: null })).toEqual({ state: 'unknown', byHand: 'unknown', reason: 'Diese App aktualisierst du in ihrer Weboberfläche.' });
	});
	it('nennt bei Frigate die Version, die ein neuer Container bekommt', async () => {
		web = {
			[at('frigate')]: 'function update_script() {\n    msg_error "To update Frigate, create a new container and transfer your configuration."\n    exit\n}\n',
			'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/install/frigate-install.sh': 'fetch_and_deploy_gh_release "frigate" "blakeblackshear/frigate" "tarball" "v0.18.4" "/opt/frigate"\n'
		};
		expect(await shown({ script: 'frigate', versions: { frigate: '0.17.0' } })).toEqual({ state: 'unknown', byHand: 'available', reason: 'Version 0.18.4 ist verfügbar, installiert ist 0.17.0. Für eine neue Version brauchst du einen neuen Container, in den du deine Konfiguration überträgst.' });
	});
	it('überlässt Apps, die ein Paket sind, der Liste der wartenden Pakete', async () => {
		web = { [at('grafana')]: script('  $STD apt upgrade -y') };
		expect(await ask({ script: 'grafana', versions: {}, packages: { grafana: '12.3.0' } })).toEqual({ state: 'packages', names: ['grafana'], installed: '12.3.0' });
		expect(await ask({ script: 'grafana', versions: {}, os: null, packages: null })).toMatchObject({ state: 'packages', installed: null });
		expect((await ask({ script: 'grafana', versions: {} })).state).toBe('unknown');
	});
	it.each([
		['n8n', 'n8n', '2.50.18', 'https://registry.npmjs.org/n8n/latest', '{"version":"2.50.19"}', '2.50.19'],
		['openwebui', 'open-webui', '0.14.2', 'https://pypi.org/pypi/open-webui/json', '{"info":{"version":"0.14.3"}}', '0.14.3'],
		['apache-tika', 'apache-tika', '3.4.0', 'https://dlcdn.apache.org/tika/', '<a href="4.10.0/">x</a> <a href="4.3.0/">x</a> <a href="KEYS">x</a>', '4.10.0'],
		['openproject', 'openproject', '17.9.9', 'https://packages.openproject.com/srv/deb/opf/openproject/stable/17/debian/dists/12/main/binary-amd64/Packages', 'Version: 17.9.12-1.a.debian12\nVersion: 17.9.2-1.b.debian12\n', '17.9.12'],
		['odoo', 'odoo', '19.0.20261201', 'https://nightly.odoo.com/19.0/nightly/deb/', '<a>odoo_19.0.20270101_all.deb</a> <a>odoo_19.0.20261230_all.deb</a>', '19.0.20270101']
	])('fragt für %s dort, wo auch das Update herkommt', async (name, app, installed, url, body, latest) => {
		web = { [url]: body };
		const compare = (versions: Record<string, string>) => ask({ script: name, versions });
		expect(await compare({ [app]: installed })).toEqual({ state: 'available', installed, latest });
		expect(await compare({ [app]: latest })).toEqual({ state: 'current', installed: latest });
		expect((await compare({ 'ollama-com': '0.1.0' })).state).toBe('unknown');
		expect(load).toHaveBeenCalledTimes(1);
	});
	it('baut keine Adressen aus fremden Namen', async () => {
		for (const name of ['../../x', 'a/b', '', 'x?y', '..']) expect((await ask({ script: name })).state).toBe('unknown');
		expect(load).not.toHaveBeenCalled();
	});
	it('fragt nach einem Fehler nicht sofort wieder', async () => {
		web[RELEASE] = 429;
		const releases = createReleases(db, load as typeof fetch);
		await releases.compare(container());
		const before = load.mock.calls.length;
		await releases.compare(container());
		expect(load).toHaveBeenCalledTimes(before);
	});
	it('schickt nichts über den Nutzer mit', async () => {
		await ask();
		const headers = (load.mock.calls as unknown as [string, RequestInit][]).map(([, init]) => init.headers);
		for (const entry of headers) expect(Object.keys(entry as object).sort()).toEqual(['accept', 'user-agent']);
	});
});

describe('Hinweise vor dem Update', () => {
	const note = (script: string, installed: string | null, latest: string | null = null, more = {}) =>
		cautionFor({ script, installed, latest, system: 'Debian 13', stops: false, waiting: true, ...more });
	it.each([
		['paperless-ngx', '2.20.15', '3.1.0', 'Auf Version 3'],
		['paperless-ngx', '2.20.1', '2.20.15', null],
		['paperless-ngx', '3.0.0', '3.1.0', null],
		['qbittorrent', '4.6.7', '5.3.2', 'neuen Container'],
		['qbittorrent', '5.0.0', '5.3.2', null],
		['projectsend', '1945', '2.10.0', 'neuen Container'],
		['projectsend', '2.9.0', '2.10.0', null],
		['pangolin', '1.19.4', '1.29.1', 'SQLite'],
		['pangolin', '1.28.0', '1.29.1', null],
		['authentik', '2026.8.1', '2026.11.1', 'AUTHENTIK_WEB__BASE_URL'],
		['authentik', '2026.11.0', '2026.11.1', null],
		['mealie', '1.0.0', '3.0.0', null]
	])('%s von %s auf %s', (script, installed, latest, expected) => {
		const text = note(script, installed, latest);
		if (expected === null) expect(text).toBeNull();
		else expect(text).toContain(expected);
	});
	it('gilt auch, wenn die Version unbekannt ist', () => {
		expect(note('erpnext', null)).toContain('ohne Rückfrage auf Version 16');
	});
	it('zeigt den großen Schritt auch, wenn die App sonst aktuell ist, alles andere nicht', () => {
		expect(note('stalwart', '0.16.27', null, { waiting: false })).toContain('Auf Version 1');
		expect(note('langfuse', '4.1.0', null, { waiting: false })).toBeNull();
		expect(note('semaphore', '2.18.0', null, { waiting: false, stops: true })).toBeNull();
	});
	it('warnt vor Skripten, die ein neueres Debian brauchen', () => {
		expect(note('immich', '2.3.1', '2.6.3', { system: 'Debian 12' })).toContain('braucht Debian 13');
		expect(note('immich', '2.3.1', '2.6.3')).toBeNull();
		expect(note('immich', '2.3.1', '2.6.3', { system: null })).toBeNull();
	});
	it('erkennt auch Skripte, die hier nicht stehen', () => {
		expect(note('neu', '1.0.0', '2.0.0', { stops: true })).toContain('stellt dieses Update Fragen');
		// It stays on its major version and only stops if it cannot tell which one that is.
		expect(note('zabbix', '7.0.1', '7.0.2', { stops: true })).toBeNull();
	});
});

it('der Update Agent liest jedes Paket, nach dem die App fragt', () => {
	const list = /appPackages = `?"?([^`"]+)/.exec(readFileSync(new URL('../../../helper/scripts.go', import.meta.url), 'utf8'))?.[1]?.split(/\s+/) ?? [];
	expect(list.length).toBeGreaterThan(50);
	expect([...packagedScripts].flatMap(packagesOf).filter((name) => !list.includes(name))).toEqual([]);
});
