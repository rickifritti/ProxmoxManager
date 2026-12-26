import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { inputProblem, installWithPastedToken, installWithToken, isIpv4, readVmid, setupSteps, updateCommand } from '../../src/lib/helper-commands.ts';
import { languages, type Language } from '../../src/lib/i18n/index.ts';
import { loadConfig, readRelease } from '../../src/lib/server/config.ts';
import { withLanguage } from '../../src/lib/server/language.ts';

const input = { host: 'pve-2', hostIp: '192.168.1.12', appIp: '192.168.1.50', ownVmid: '150', version: '1.2.3' };
let dir: string;
beforeEach(() => (dir = mkdtempSync(join(tmpdir(), 'proxmoxmanager-commands-'))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('Befehle für den Update Agent', () => {
	it('lädt den Agent passend zur App', () => {
		expect(updateCommand(input)).toContain('/releases/download/v1.2.3/proxmoxmanager-helper.tar.gz');
		expect(updateCommand(input)).toMatch(/install\.sh 192\.168\.1\.12 192\.168\.1\.50 150$/);
		expect(updateCommand({ ...input, version: null })).toContain('/releases/latest/download/');
	});
	it.each([['stimmt', true], ['stimmt nicht', false], ['fehlt', false]])('packt den Agent nur aus, wenn die Prüfsumme passt: %s', (sum, works) => {
		const from = join(dir, 'release');
		const target = join(dir, 'host');
		mkdirSync(from);
		// The installer of this package only says that it has been started.
		writeFileSync(join(dir, 'install.sh'), 'echo installiert\n');
		execFileSync('tar', ['-czf', join(from, 'proxmoxmanager-helper.tar.gz'), '-C', dir, 'install.sh']);
		const digest = createHash('sha256').update(sum === 'stimmt' ? readFileSync(join(from, 'proxmoxmanager-helper.tar.gz')) : 'x').digest('hex');
		if (sum !== 'fehlt') writeFileSync(join(from, 'proxmoxmanager-helper.tar.gz.sha256'), `${digest}  proxmoxmanager-helper.tar.gz\n`);
		const command = updateCommand(input)
			.replaceAll('https://github.com/rickifritti/ProxmoxManager/releases/download/v1.2.3', `file://${from}`)
			.replaceAll('/root/proxmoxmanager-helper', target);
		const { stdout } = spawnSync('bash', ['-c', `cd '${from}' && ${command}; pwd`], { encoding: 'utf8' });
		expect(stdout.includes('installiert')).toBe(works);
		expect(existsSync(join(target, 'install.sh'))).toBe(works);
		// The shell of the user stays where it was.
		expect(stdout.trim().endsWith('/release')).toBe(true);
	});
	it.each([
		{ hostIp: '' }, { hostIp: '192.168.1.12; ls' }, { hostIp: '192.168.1.999' }, { appIp: '$(ls)' }, { appIp: '192.168.1' },
		{ ownVmid: '' }, { ownVmid: '15' }, { ownVmid: '150 x' }, { host: "pve'2" }, { host: '' }
	])('macht aus %o keinen Befehl', (change) => {
		expect(inputProblem({ ...input, ...change })).not.toBeNull();
		expect(() => updateCommand({ ...input, ...change })).toThrow();
		expect(() => setupSteps({ ...input, ...change }, null, true)).toThrow();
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
		const commands = [updateCommand(input), ...setupSteps(input, null, true).map((s) => s.command), ...setupSteps(input, '192.168.1.11', false).map((s) => s.command), installWithPastedToken(input).command];
		for (const command of commands) execFileSync('bash', ['-n', '-c', command]);
	}));
});

/** Runs a step for the console of the app on a copy of its settings. */
function onApp(command: string, env: string, typed = '') {
	const file = join(dir, 'env');
	writeFileSync(file, env);
	const sed = join(dir, 'sed');
	// macOS wants an ending after -i.
	writeFileSync(sed, `#!/bin/bash\nshift\n/usr/bin/sed "$1" "$2" > '${dir}/out' && cat '${dir}/out' > "$2"\n`);
	const systemctl = join(dir, 'systemctl');
	writeFileSync(systemctl, `#!/bin/bash\necho "$*" >> '${dir}/calls'\n`);
	for (const program of [sed, systemctl]) chmodSync(program, 0o755);
	const { stdout } = spawnSync('bash', ['-c', command.replaceAll('/etc/proxmoxmanager/env', file)], {
		input: `${typed}\n`, encoding: 'utf8', env: { PATH: `${dir}:/usr/bin:/bin` }
	});
	return { env: readFileSync(file, 'utf8'), said: stdout, restarted: spawnSync('test', ['-f', join(dir, 'calls')]).status === 0 };
}
const parsed = (env: string) =>
	loadConfig({
		PVE_URLS: 'https://192.168.1.11:8006', PVE_TOKEN_ID: 'a@pve!b', PVE_TOKEN_SECRET: '12345678-1234-1234-1234-123456789abc', OWN_VMID: '150',
		...Object.fromEntries(env.split('\n').filter((line) => /^\w+=/.test(line)).map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]))
	}).helper;

describe('Eintragen in ProxmoxManager', () => {
	const token = 'ab'.repeat(32);
	it('trägt den ersten Host mit Token ein', () => {
		const step = setupSteps(input, null, true).at(-1)!;
		const { env, restarted } = onApp(step.command, 'PORT=443\n# HELPERS=\n# HELPER_TOKEN=', token);
		expect(env).toContain('PORT=443\n');
		expect(env).not.toContain('#');
		expect(parsed(env)).toMatchObject({ token });
		expect(parsed(env)!.urls.get('pve-2')!.href).toBe('https://192.168.1.12:8010/');
		expect(restarted).toBe(true);
	});
	it('ändert mit einem falschen Token nichts', () => {
		const before = 'PORT=443\n# HELPERS=\n# HELPER_TOKEN=\n';
		const { env, said, restarted } = onApp(setupSteps(input, null, true).at(-1)!.command, before, 'falsch');
		expect(env).toBe(before);
		expect(said).toContain('nichts geändert');
		expect(restarted).toBe(false);
	});
	it('holt den Token von einem Host, der läuft', () => {
		// The installer takes the file next to it instead of making a new token.
		expect(installWithToken(input, '192.168.1.11').command).toMatch(/scp root@192\.168\.1\.11:\S+ \S+\/token &&\nAPP_LANGUAGE=de sh \S+install\.sh/);
		expect(() => installWithToken(input, 'x; ls')).toThrow();
	});
	it.each([['ab'.repeat(32), true], ['falsch', false]])('installiert mit eingefügtem Token %s: %s', (typed, works) => {
		writeFileSync(join(dir, 'install.sh'), `cat '${dir}/token' > '${dir}/used'\necho "$@" >> '${dir}/used'\n`);
		const { command } = installWithToken(input, null);
		const local = command.slice(command.indexOf('read -rp')).replaceAll('/root/proxmoxmanager-helper', dir);
		const { stdout } = spawnSync('bash', ['-c', local], { input: `${typed}\n`, encoding: 'utf8' });
		expect(existsSync(join(dir, 'used'))).toBe(works);
		if (works) expect(readFileSync(join(dir, 'used'), 'utf8')).toBe(`${typed}192.168.1.12 192.168.1.50 150\n`);
		else expect(stdout).toContain('nichts geändert');
		// It does not stay behind.
		expect(existsSync(join(dir, 'token'))).toBe(false);
	});
	it.each(Object.keys(languages) as Language[])('der Installer antwortet auch auf „%s“', (id) => {
		const { command } = withLanguage(id, () => ({ command: updateCommand(input).split('\n').at(-1)! }));
		// Not on a Proxmox host, so it stops before it changes anything.
		const { status, stdout, stderr } = spawnSync('sh', ['-c', command.replace('/root/proxmoxmanager-helper', '../helper/deploy')], { encoding: 'utf8' });
		expect(status).toBe(1);
		expect(stdout).toBe('');
		expect(stderr).toMatch({ de: /^Abbruch: (Bitte als root|Das ist kein Proxmox)/, en: /^Stopped: (Please run this as root|This is not a Proxmox)/ }[id]);
	});
	it('hängt weitere Hosts an, auch mehrmals', () => {
		const command = setupSteps(input, '192.168.1.11', false).at(-1)!.command;
		const once = onApp(command, `HELPERS=pve-1=https://192.168.1.11:8010\nHELPER_TOKEN=${token}\n`).env;
		const twice = onApp(command, once).env;
		for (const env of [once, twice]) expect([...parsed(env)!.urls.keys()]).toEqual(['pve-1', 'pve-2']);
	});
});

it('kennt das Release nur, wenn beide Dateien stimmen', () => {
	expect(readRelease(dir)).toBeNull();
	writeFileSync(join(dir, 'VERSION'), '1.2.3\n');
	expect(readRelease(dir)).toBeNull();
	writeFileSync(join(dir, 'helper.sha256'), 'kaputt\n');
	expect(readRelease(dir)).toBeNull();
	writeFileSync(join(dir, 'helper.sha256'), `${'0f'.repeat(32)}\n`);
	expect(readRelease(dir)).toEqual({ version: '1.2.3', helperBuild: '0f'.repeat(32) });
});
