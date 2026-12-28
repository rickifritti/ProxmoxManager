import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, sign } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readKeys } from '../../../deploy/container/signature.mjs';
import { makeKey, openKey } from '../../../deploy/sign.mjs';
import { inputProblem, isIpv4, isReleaseKey, readVmid, renewSteps, setupSteps, updateCommand } from '../../src/lib/helper-commands.ts';
import { languages, type Language } from '../../src/lib/i18n/index.ts';
import { loadConfig, readRelease } from '../../src/lib/server/config.ts';
import { withLanguage } from '../../src/lib/server/language.ts';

const PASSPHRASE = 'Schlüssel nur für Tests';
const key = makeKey(PASSPHRASE);
/** macOS has its own openssl, which does not know this kind of key. Proxmox has the usual one. */
const OPENSSL_DIR = ['/usr/bin', '/opt/homebrew/bin', '/usr/local/bin'].find((path) => spawnSync(`${path}/openssl`, ['version'], { encoding: 'utf8' }).stdout?.startsWith('OpenSSL '))!;
/** As deploy/sign.mjs does. Another passphrase means another key. */
function signSums(from: string, version: string, by = PASSPHRASE, names = ['proxmoxmanager-helper.tar.gz']) {
	const lines = names.map((name) => `${createHash('sha256').update(readFileSync(join(from, name))).digest('hex')}  ${name}\n`);
	const sums = Buffer.from(`ProxmoxManager ${version}\n${lines.join('')}`);
	writeFileSync(join(from, 'SHA256SUMS'), sums);
	writeFileSync(join(from, 'SHA256SUMS.sig'), sign(null, sums, openKey(by === PASSPHRASE ? key.file : makeKey(by).file, by)));
}
const input = { host: 'pve-2', hostIp: '192.168.1.12', appIp: '192.168.1.50', ownVmid: '150', release: { version: '1.2.3', key: key.publicKey } };
let dir: string;
beforeEach(() => (dir = mkdtempSync(join(tmpdir(), 'proxmoxmanager-commands-'))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('Befehle für den Update Agent', () => {
	it('lädt den Agent passend zur App', () => {
		expect(updateCommand(input)).toContain('/releases/download/v1.2.3/proxmoxmanager-helper.tar.gz');
		expect(updateCommand(input)).toMatch(/install\.sh 192\.168\.1\.12 192\.168\.1\.50 150$/);
		expect(updateCommand({ ...input, release: { version: '1.3.0-beta.2', key: key.publicKey } })).toContain('/releases/download/v1.3.0-beta.2/proxmoxmanager-helper.tar.gz');
		expect(updateCommand({ ...input, release: null })).toContain('/releases/latest/download/');
	});
	it.each<[string, boolean, (from: string) => void]>([
		['wenn alles stimmt', true, () => {}],
		['nicht bei einem anderen Paket', false, (from) => writeFileSync(join(from, 'proxmoxmanager-helper.tar.gz'), 'x')],
		['nicht bei geänderten Prüfsummen', false, (from) => writeFileSync(join(from, 'SHA256SUMS'), `${readFileSync(join(from, 'SHA256SUMS'), 'utf8')}\n`)],
		['nicht bei fremder Signatur', false, (from) => signSums(from, '1.2.3', 'jemand anderes')],
		['nicht bei einer anderen Version', false, (from) => signSums(from, '1.2.2')],
		['nicht, wenn das Paket in der Liste fehlt', false, (from) => signSums(from, '1.2.3', PASSPHRASE, [])],
		['nicht ohne Signatur', false, (from) => rmSync(join(from, 'SHA256SUMS.sig'))]
	])('packt den Agent aus, %s', (_name, works, change) => {
		const from = join(dir, 'release');
		const target = join(dir, 'host');
		mkdirSync(from);
		// The installer of this package only says that it has been started.
		writeFileSync(join(dir, 'install.sh'), 'echo installiert\n');
		execFileSync('tar', ['-czf', join(from, 'proxmoxmanager-helper.tar.gz'), '-C', dir, 'install.sh']);
		signSums(from, '1.2.3');
		change(from);
		const command = updateCommand(input)
			.replaceAll('https://github.com/rickifritti/ProxmoxManager/releases/download/v1.2.3', `file://${from}`)
			.replaceAll('/root/proxmoxmanager-helper', target);
		const { stdout } = spawnSync('bash', ['-c', `cd '${from}' && ${command}; pwd`], { encoding: 'utf8', env: { ...process.env, PATH: `${OPENSSL_DIR}:${process.env.PATH}` } });
		expect(stdout.includes('installiert')).toBe(works);
		expect(existsSync(join(target, 'install.sh'))).toBe(works);
		// The shell of the user stays where it was.
		expect(stdout.trim().endsWith('/release')).toBe(true);
	});
	it('steht in der Anleitung genauso, mit dem echten Schlüssel', () => {
		const [realKey] = readKeys(readFileSync('../deploy/container/release-key.txt', 'utf8'));
		expect(isReleaseKey(realKey!)).toBe(true);
		const lines = updateCommand({ ...input, release: { version: '1.2.3', key: realKey! } }).replaceAll('download/v1.2.3', 'latest/download').split('\n').slice(0, -1);
		// The guide does not know the version.
		const expected = lines.filter((line) => !line.startsWith('grep -x')).join('\n');
		expect(readFileSync('../docs/update-agent.md', 'utf8').split(expected)).toHaveLength(3);
	});
	it('nimmt keinen Schlüssel, der keiner ist', () => {
		for (const wrong of ['', 'x; reboot', `${key.publicKey}\n`, `${key.publicKey};ls`]) expect(() => updateCommand({ ...input, release: { version: '1.2.3', key: wrong } })).toThrow();
		expect(() => updateCommand({ ...input, release: { version: '1.2.3;ls', key: key.publicKey } })).toThrow();
	});
	it.each([
		{ hostIp: '' }, { hostIp: '192.168.1.12; ls' }, { hostIp: '192.168.1.999' }, { appIp: '$(ls)' }, { appIp: '192.168.1' },
		{ ownVmid: '' }, { ownVmid: '15' }, { ownVmid: '150 x' }, { host: "pve'2" }, { host: '' }
	])('macht aus %o keinen Befehl', (change) => {
		expect(inputProblem({ ...input, ...change })).not.toBeNull();
		expect(() => updateCommand({ ...input, ...change })).toThrow();
		expect(() => setupSteps({ ...input, ...change })).toThrow();
		expect(() => renewSteps({ ...input, ...change })).toThrow();
	});
	it('erkennt IPv4-Adressen', () => {
		expect(isIpv4('10.0.0.1')).toBe(true);
		for (const wrong of ['010.0.0.1', '1.2.3.4\n', 'fe80::1', '1.2.3.4/24']) expect(isIpv4(wrong)).toBe(false);
	});
	it('gibt dem Installer in jeder Sprache dasselbe Wort für „keine VMID“', () => {
		for (const id of Object.keys(languages) as Language[]) {
			expect(withLanguage(id, () => readVmid(languages[id].texts.agent.noVmid))).toBe('keine');
		}
		expect(withLanguage('en', () => ['None', 'keine', '150'].map(readVmid))).toEqual(['keine', 'keine', '150']);
		expect(withLanguage('en', () => inputProblem({ ...input, ownVmid: 'none; ls' }))).toMatch(/VMID/);
	});
	it.each(Object.keys(languages) as Language[])('besteht auch auf „%s“ aus gültigen Shell-Befehlen', (id) => withLanguage(id, () => {
		const commands = [updateCommand(input), ...setupSteps(input).map((s) => s.command), ...renewSteps(input).map((s) => s.command)];
		for (const command of commands) execFileSync('bash', ['-n', '-c', command]);
	}));
});

/** Runs a step for the console of the app, with the real script on a copy of its settings. */
function onApp(command: string, env: string, typed = '', APP_LANGUAGE = 'de') {
	const file = join(dir, 'env');
	const current = join(dir, 'current');
	writeFileSync(file, env, { mode: 0o600 });
	writeFileSync(join(dir, 'language'), APP_LANGUAGE);
	mkdirSync(join(current, 'container'), { recursive: true });
	const local = (name: string) => readFileSync(`../deploy/container/${name}`, 'utf8')
		.replaceAll('/opt/proxmoxmanager/current', current).replaceAll('/etc/proxmoxmanager/', `${dir}/`);
	writeFileSync(join(current, 'container/texts.sh'), local('texts.sh'));
	const programs = { 'proxmoxmanager-agent': local('agent.sh'), systemctl: `#!/bin/sh\necho "$*" >> '${dir}/calls'\n`, id: '#!/bin/sh\necho 0\n' };
	for (const [name, code] of Object.entries(programs)) writeFileSync(join(dir, name), code, { mode: 0o755 });
	rmSync(join(dir, 'calls'), { force: true });
	const { status, stdout, stderr } = spawnSync('bash', ['-c', command], { input: `${typed}\n`, encoding: 'utf8', env: { PATH: `${dir}:/usr/bin:/bin` } });
	return { status, env: readFileSync(file, 'utf8'), said: stdout + stderr, restarted: existsSync(join(dir, 'calls')), mode: statSync(file).mode & 0o777 };
}
const parsed = (env: string) =>
	loadConfig({
		PVE_URLS: 'https://192.168.1.11:8006', PVE_TOKEN_ID: 'a@pve!b', PVE_TOKEN_SECRET: '12345678-1234-1234-1234-123456789abc', OWN_VMID: '150',
		...Object.fromEntries(env.split('\n').filter((line) => /^\w+=/.test(line)).map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]))
	}).helper!;

describe('Eintragen in ProxmoxManager', () => {
	const [token, second, old] = ['ab', 'cd', 'ef'].map((pair) => pair.repeat(32)) as [string, string, string];
	const register = (host: string, hostIp: string) => setupSteps({ ...input, host, hostIp }).at(-1)!.command;
	const both = 'pve-1=https://192.168.1.11:8010,pve-2=https://192.168.1.12:8010';

	it('trägt den ersten Host mit seinem Token ein, sonst ändert sich nichts', () => {
		const { env, restarted, said, mode } = onApp(register('pve-2', '192.168.1.12'), 'PORT=443\n# Kommentar\n# HELPERS=\n# HELPER_TOKENS=', ` ${token} `);
		expect(env).toBe(`PORT=443\n# Kommentar\nHELPERS=pve-2=https://192.168.1.12:8010\nHELPER_TOKENS=pve-2=${token}\n`);
		expect(parsed(env).urls.get('pve-2')!.href).toBe('https://192.168.1.12:8010/');
		expect(restarted).toBe(true);
		expect(mode).toBe(0o600);
		expect(said).toContain('Fertig. ProxmoxManager nutzt jetzt den Update Agent auf pve-2.');
		expect(said).not.toContain(token);
	});
	it('ändert mit einem falschen Token oder ohne Angaben nichts', () => {
		const before = `HELPERS=${both}\nHELPER_TOKEN=${old}\n`;
		for (const [command, typed, says] of [[register('pve-2', '192.168.1.12'), 'falsch', 'nichts geändert'], [register('pve-2', '192.168.1.12'), '', 'nichts geändert'], ['proxmoxmanager-agent', token, 'Aufruf'], ['proxmoxmanager-agent "pve 2" 1.2.3.4', token, 'Aufruf']] as const) {
			const { status, env, said, restarted } = onApp(command, before, typed);
			expect([status, env, restarted]).toEqual([1, before, false]);
			expect(said).toContain(says);
		}
	});
	it('stellt eine alte Einrichtung Host für Host um', () => {
		const start = `HELPERS="${both}"\nPORT=443\nHELPER_TOKEN=${old}\n`;
		const once = onApp(register('pve-2', '192.168.1.12'), start, second).env;
		// The other host goes on with the shared token.
		expect(Object.fromEntries(parsed(once).tokens)).toEqual({ 'pve-1': old, 'pve-2': second });
		const twice = onApp(register('pve-1', '192.168.1.11'), once, token).env;
		expect(Object.fromEntries(parsed(twice).tokens)).toEqual({ 'pve-1': token, 'pve-2': second });
		// Nobody needs it any more.
		expect(twice).not.toContain(old);
		expect(twice).toContain('PORT=443\n');
	});
	it('ersetzt Adresse und Token eines Hosts, den es schon gibt', () => {
		const start = onApp(register('pve-1', '192.168.1.11'), 'HELPERS=\n', old).env;
		const { env } = onApp(register('pve-1', '192.168.1.99'), onApp(register('pve-12', '192.168.1.12'), start, second).env, token);
		expect([...parsed(env).urls].map(([name, url]) => [name, url.hostname])).toEqual([['pve-12', '192.168.1.12'], ['pve-1', '192.168.1.99']]);
		expect(Object.fromEntries(parsed(env).tokens)).toEqual({ 'pve-12': second, 'pve-1': token });
	});
	it('antwortet auf Englisch, wenn der Container so eingerichtet ist', () => {
		expect(onApp(register('pve-2', '192.168.1.12'), '', 'x', 'en').said).toContain('This is not the token. Nothing was changed.');
	});
});

describe('Installieren auf dem Host', () => {
	/** Runs everything after the download. The installer here does what the real one does with the token. */
	function onHost(command: string, code: number) {
		const conf = join(dir, 'conf');
		mkdirSync(conf);
		writeFileSync(join(conf, 'token'), 'alt');
		writeFileSync(join(dir, 'install.sh'), `[ ${code} = 0 ] || exit ${code}\n[ ! -f '${dir}/token' ] || cp '${dir}/token' '${conf}/token'\necho "$@"\n`);
		const local = command.slice(command.indexOf('tar -xzf')).replace(/^.*\) &&\n/, '').replaceAll('/root/proxmoxmanager-helper', dir).replaceAll('/etc/proxmoxmanager-helper', conf);
		const { stdout } = spawnSync('bash', ['-c', local], { encoding: 'utf8' });
		return { stdout, token: readFileSync(join(conf, 'token'), 'utf8'), left: existsSync(join(dir, 'token')) };
	}
	it('behält beim Installieren den Token und zeigt ihn am Ende', () => {
		expect(onHost(setupSteps(input)[0]!.command, 0)).toEqual({ stdout: '192.168.1.12 192.168.1.50 150\nalt\n', token: 'alt', left: false });
	});
	it('erneuert den Token und zeigt den neuen', () => {
		const { stdout, token, left } = onHost(renewSteps(input)[0]!.command, 0);
		expect(token).toMatch(/^[0-9a-f]{64}$/);
		expect(stdout).toBe(`192.168.1.12 192.168.1.50 150\n${token}\n`);
		expect(left).toBe(false);
	});
	it('lässt den Token in Ruhe, wenn der Installer abbricht, zum Beispiel weil ein Update läuft', () => {
		expect(onHost(renewSteps(input)[0]!.command, 1)).toEqual({ stdout: '', token: 'alt', left: false });
	});
	it.each(Object.keys(languages) as Language[])('der Installer antwortet auch auf „%s“', (id) => {
		const { command } = withLanguage(id, () => ({ command: updateCommand(input).split('\n').at(-1)! }));
		// Not on a Proxmox host, so it stops before it changes anything.
		const { status, stdout, stderr } = spawnSync('sh', ['-c', command.replace('/root/proxmoxmanager-helper', '../helper/deploy')], { encoding: 'utf8' });
		expect(status).toBe(1);
		expect(stdout).toBe('');
		expect(stderr).toMatch({ de: /^Abbruch: (Bitte als root|Das ist kein Proxmox)/, en: /^Stopped: (Please run this as root|This is not a Proxmox)/ }[id]);
	});
});

it('kennt das Release nur, wenn alle Dateien stimmen', () => {
	expect(readRelease(dir)).toBeNull();
	writeFileSync(join(dir, 'VERSION'), '1.2.3\n');
	expect(readRelease(dir)).toBeNull();
	writeFileSync(join(dir, 'helper.sha256'), 'kaputt\n');
	expect(readRelease(dir)).toBeNull();
	writeFileSync(join(dir, 'helper.sha256'), `${'0f'.repeat(32)}\n`);
	expect(readRelease(dir)).toBeNull();
	mkdirSync(join(dir, 'container'));
	writeFileSync(join(dir, 'container/release-key.txt'), '# Hinweis\nkaputt\n');
	expect(readRelease(dir)).toBeNull();
	writeFileSync(join(dir, 'container/release-key.txt'), `# Hinweis\n${key.publicKey}\n`);
	expect(readRelease(dir)).toEqual({ version: '1.2.3', helperBuild: '0f'.repeat(32), key: key.publicKey });
	// Otherwise a beta could not be updated by click any more.
	writeFileSync(join(dir, 'VERSION'), '1.3.0-beta.1\n');
	expect(readRelease(dir)?.version).toBe('1.3.0-beta.1');
});
