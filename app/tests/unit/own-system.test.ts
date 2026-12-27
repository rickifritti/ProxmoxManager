import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createOwnSystem, readWaiting } from '../../src/lib/server/services/own-system.ts';

const container = resolve('../deploy/container');
const INST = `Inst libssl3t64 [3.5.1-1] (3.5.4-1~deb13u2 Debian-Security:13/stable-security [amd64])
Inst tzdata [2025b-4] (2025b-4+deb13u1 Debian:13.2/stable [all])
Inst linux-neu (6.12 Debian:13.2/stable [amd64])
Inst nodejs [24.1] (24.2 Node.js:nodistro [amd64]) []
Conf libssl3t64 (3.5.4-1~deb13u2 Debian-Security:13/stable-security [amd64])`;

const SOURCES = `@@proxmoxmanager-sources@@
Installed: libssl3t64 3.5.1-1 openssl 3.5.1-1
Installed: tzdata 2025b-4 tzdata 2025b-4
Installed: nodejs 24.1 nodejs 24.1
Package: libssl3t64
Source: openssl
Version: 3.5.4-1~deb13u2
Package: tzdata
Version: 2025b-4+deb13u1
Package: linux-neu
Version: 6.12
Source: linux (6.12.1)
`;

let dir: string;
let clock: number;
const file = (name: string) => join(dir, name);
beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'pm-packages-'));
	clock = Math.floor(Date.now() / 1000);
	writeFileSync(file('unit'), '');
	writeFileSync(file('dpkg'), '');
	installedAt(clock - 86_400);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));
const installedAt = (at: number) => utimesSync(file('dpkg'), at, at);
const result = ({ at = clock, id = 'debian', incomplete = false, complete = true, lines = INST, sources = SOURCES } = {}) =>
	`AT=${at}\nID=${id}\nVERSION=13\n${incomplete ? 'INCOMPLETE=1\n' : ''}Reading package lists...\n${lines}\n${complete ? 'COMPLETE=1\n' : ''}${sources}`;
const answer = (options = {}) => writeFileSync(file('result'), result(options));
/** What the system service does first */
const picked = () => rmSync(file('request'));

describe('OS des eigenen Containers', () => {
	const setup = () => createOwnSystem({ requestFile: file('request'), resultFile: file('result'), packagesFile: file('dpkg'), unitFile: file('unit'), now: () => clock });

	it('zählt Pakete, Sicherheitsupdates und fremde Quellen', () => {
		expect(readWaiting(result())).toMatchObject({ at: clock, name: 'Debian 13', packages: 4, security: 1, other: ['nodejs'], error: null });
		expect(readWaiting(result({ lines: '' }))).toMatchObject({ packages: 0, error: null });
	});
	it('nennt zu jedem Paket die Quelle, wie der Update Agent', () => {
		const none = { source: null, sourceFrom: null, sourceTo: null };
		expect(readWaiting(result()).list).toEqual([
			{ name: 'libssl3t64', from: '3.5.1-1', to: '3.5.4-1~deb13u2', security: true, foreign: false, source: 'openssl', sourceFrom: '3.5.1-1', sourceTo: '3.5.4-1~deb13u2' },
			{ name: 'tzdata', from: '2025b-4', to: '2025b-4+deb13u1', security: false, foreign: false, source: 'tzdata', sourceFrom: '2025b-4', sourceTo: '2025b-4+deb13u1' },
			{ name: 'linux-neu', from: null, to: '6.12', security: false, foreign: false, source: 'linux', sourceFrom: null, sourceTo: '6.12.1' },
			{ name: 'nodejs', from: '24.1', to: '24.2', security: false, foreign: true, ...none }
		]);
		// Another source, or nonsense: then it is not known.
		const odd = (sources: string) => readWaiting(result({ sources: `@@proxmoxmanager-sources@@\n${sources}` })).list![0];
		expect(odd(SOURCES.split('\n').slice(1).join('\n').replace('openssl 3.5.1-1', 'anders 3.5.1-1'))).toMatchObject(none);
		expect(odd('Package: libssl3t64\nVersion: 3.5.4-1~deb13u2\nSource: <b>\n')).toMatchObject(none);
		expect(odd('')).toMatchObject(none);
	});
	it('fragt nach dem Update der App einmal nach den Quellen', () => {
		const own = setup();
		answer({ sources: '' });
		expect(own.view()).toMatchObject({ state: 'available', packages: 4 });
		expect(own.packages()).toBeNull();
		expect(existsSync(file('request'))).toBe(true);
		picked();
		own.view();
		expect(existsSync(file('request'))).toBe(false);
		clock += 5;
		answer();
		expect(own.view()).toMatchObject({ state: 'available' });
		expect(own.packages()).toMatchObject({ name: 'Debian 13', packages: 4, list: { length: 4 } });
		expect(existsSync(file('request'))).toBe(false);
	});
	it('hält Unklares nie für aktuell', () => {
		expect(readWaiting(result({ lines: '', incomplete: true })).error).toBe('sources');
		expect(readWaiting(result({ incomplete: true })).error).toBeNull();
		expect(readWaiting(result({ complete: false })).error).toBe('check');
		expect(readWaiting('').error).toBe('check');
	});
	it('fragt den Systemdienst und zeigt seine Antwort', () => {
		const own = setup();
		expect(own.view()).toEqual({ state: 'checking' });
		expect(existsSync(file('request'))).toBe(true);
		picked();
		clock += 20;
		expect(own.view()).toEqual({ state: 'checking' });
		answer();
		expect(own.view()).toEqual({ state: 'available', name: 'Debian 13', packages: 4, security: 1, other: ['nodejs'] });
		expect(existsSync(file('request'))).toBe(false);
		clock += 5 * 3600;
		own.view();
		expect(existsSync(file('request'))).toBe(false);
		// The old answer stays until the new one is there.
		clock += 2 * 3600;
		expect(own.view()).toMatchObject({ state: 'available' });
		expect(existsSync(file('request'))).toBe(true);
	});
	it('sieht nach dem Installieren neu nach, aber nicht mittendrin', () => {
		const own = setup();
		answer({ at: clock - 600 });
		expect(own.view()).toMatchObject({ state: 'available' });
		installedAt(clock - 5);
		expect(own.view()).toEqual({ state: 'checking' });
		expect(existsSync(file('request'))).toBe(false);
		clock += 60;
		own.view();
		expect(existsSync(file('request'))).toBe(true);
		picked();
		answer({ lines: '' });
		expect(own.view()).toEqual({ state: 'current', name: 'Debian 13', checkedAt: clock });
	});
	it('sagt es, wenn niemand antwortet, und fragt nicht dauernd', () => {
		const own = setup();
		own.view();
		picked();
		clock += 7 * 60;
		expect(own.view()).toEqual({ state: 'unknown', reason: 'Der Container ließ sich nicht abfragen.' });
		expect(existsSync(file('request'))).toBe(false);
		clock += 9 * 60;
		own.view();
		expect(existsSync(file('request'))).toBe(true);
		answer({ at: clock - 90_000 });
		expect(own.view()).toMatchObject({ state: 'checking' });
		installedAt(clock - 100_000);
		expect(own.view()).toMatchObject({ state: 'unknown' });
	});
	it('nennt fehlende Paketquellen und bleibt still, wo es nicht geht', () => {
		answer({ lines: '', incomplete: true });
		expect(setup().view()).toEqual({ state: 'unknown', reason: 'Nicht alle Paketquellen des Containers haben geantwortet.' });
		answer({ id: 'alpine' });
		expect(setup().view()).toBeNull();
		rmSync(file('unit'));
		answer();
		expect(setup().view()).toBeNull();
	});
	it('fällt nicht um, wenn sich die Anfrage nicht schreiben lässt', () => {
		const own = createOwnSystem({ requestFile: file('fehlt/request'), resultFile: file('result'), packagesFile: file('dpkg'), unitFile: file('unit'), now: () => clock });
		expect(own.view()).toEqual({ state: 'checking' });
	});
});

describe('Nachsehen im Container', () => {
	const look = (apt: string) => {
		mkdirSync(file('bin'), { recursive: true });
		for (const [name, body] of [['apt-get', `echo "$*" >> '${dir}/calls'\n${apt}`], ['timeout', 'shift; exec "$@"'], ['dpkg-query', `grep ^Installed '${file('sources')}'`], ['apt-cache', `echo "$*" >> '${file('shown')}'\nprintf 'Description: x\\n'; grep -v ^Installed '${file('sources')}'`]] as const) {
			writeFileSync(file(`bin/${name}`), `#!/bin/sh\n${body}\n`);
			chmodSync(file(`bin/${name}`), 0o755);
		}
		writeFileSync(file('sources'), SOURCES);
		writeFileSync(file('os-release'), 'ID=debian\nVERSION_ID="13"\n');
		execFileSync('sh', [join(container, 'packages.sh')], { env: { ...process.env, PATH: `${file('bin')}:${process.env.PATH}`, FILE: file('result'), OS_RELEASE: file('os-release') } });
		return readWaiting(readFileSync(file('result'), 'utf8'));
	};
	const list = `case "$*" in *upgrade) cat <<'X'\n${INST}\nX\n;; esac`;

	it('schreibt auf, was wartet, und installiert nichts', () => {
		expect(look(list)).toMatchObject({ name: 'Debian 13', packages: 4, security: 1, error: null });
		expect(statSync(file('result')).mode & 0o777).toBe(0o644);
		const calls = readFileSync(file('calls'), 'utf8').trim().split('\n');
		expect(calls).toHaveLength(2);
		for (const call of calls) expect(call).toMatch(/ update$|^-s .*upgrade$/);
	});
	it('schreibt die Quellen der Pakete dazu', () => {
		expect(look(list).list).toEqual(readWaiting(result()).list);
		expect(readFileSync(file('shown'), 'utf8').trim()).toBe('show libssl3t64 tzdata linux-neu nodejs');
		expect(readFileSync(file('result'), 'utf8')).not.toContain('Description');
	});
	it('gibt Fehler weiter', () => {
		expect(look('case "$*" in *update) exit 100 ;; esac').error).toBe('sources');
		expect(look('exit 100').error).toBe('check');
	});
	it('nutzt dieselben Dateien wie die App', () => {
		const unit = (name: string) => readFileSync(join(container, name), 'utf8');
		const app = readFileSync('src/lib/server/services/index.ts', 'utf8');
		expect(unit('proxmoxmanager-packages.path')).toContain('PathExists=/var/lib/proxmoxmanager/packages-request');
		expect(unit('proxmoxmanager-packages.service')).toContain('ExecStartPre=/bin/rm -rf /var/lib/proxmoxmanager/packages-request');
		expect(app).toContain("'packages-request'");
		const target = /^Environment=FILE=(.*)$/m.exec(unit('proxmoxmanager-packages.service'))![1]!;
		expect(app).toContain(`resultFile: '${target}'`);
		expect(unit('proxmoxmanager.service')).toMatch(/^Wants=.*proxmoxmanager-packages\.path/m);
	});
});
