import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, sign, X509Certificate } from 'node:crypto';
import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createServer as createHttps } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { isNewer, update } from '../../../deploy/container/update.mjs';
import { makeKey, openKey } from '../../../deploy/sign.mjs';
import { languageList } from '../../src/lib/i18n/index.ts';
import { loadConfig } from '../../src/lib/server/config.ts';
import { compareVersions } from '../../src/lib/version.ts';

const REPO = resolve('..');
const ASSET = 'proxmoxmanager-linux-amd64.tar.gz';
const key = makeKey('Schlüssel nur für Tests');
const secretKey = openKey(key.file, 'Schlüssel nur für Tests');
const uid = String(process.getuid!());
/** macOS has its own openssl, which cannot make the hashes that Linux uses. */
const OPENSSL = ['openssl', '/opt/homebrew/bin/openssl', '/usr/local/bin/openssl'].find(
	(path) => spawnSync(path, ['passwd', '-6', '-stdin'], { input: 'x\n' }).status === 0
)!;
let dir: string;
beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'proxmoxmanager-deploy-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const write = (file: string, content: string, mode = 0o644) => {
	mkdirSync(join(file, '..'), { recursive: true });
	writeFileSync(file, content);
	chmodSync(file, mode);
};
/** A small package with the real system files, but without the app and Node.js */
function pack(target: string, version: string, nodeWorks = true) {
	const root = mkdtempSync(join(dir, 'pack-'));
	cpSync(join(REPO, 'deploy/container'), join(root, 'proxmoxmanager/container'), { recursive: true });
	write(join(root, 'proxmoxmanager/VERSION'), `${version}\n`);
	write(join(root, 'proxmoxmanager/helper.sha256'), `helfer-${version}\n`);
	write(join(root, 'proxmoxmanager/node/bin/node'), `#!/bin/sh\n${nodeWorks ? 'exit 0' : 'exit 1'}\n`, 0o755);
	execFileSync('tar', ['-czf', target, '-C', root, 'proxmoxmanager'], { env: { ...process.env, COPYFILE_DISABLE: '1' } });
	return `${createHash('sha256').update(readFileSync(target)).digest('hex')}  ${ASSET}\n`;
}

describe('Installation auf dem Proxmox-Host', () => {
	const SECRET = '12345678-1234-1234-1234-123456789abc';
	const at = (...parts: string[]) => join(dir, ...parts);
	const program = (name: string, body: string) => write(at('bin', name), `#!/bin/bash\nD='${dir}'\necho "${name} $*" >> "$D/calls"\n${body}\n`, 0o755);
	const calls = () => readFileSync(at('calls'), 'utf8');

	beforeEach(() => {
		mkdirSync(at('files'));
		write(at('files', `${ASSET}.sha256`), pack(at('files', ASSET), '1.2.3'));
		write(at('pve/pve-root-ca.pem'), 'CA');
		mkdirSync(at('rootfs/etc/systemd/system'), { recursive: true });
		mkdirSync(at('rootfs/etc/profile.d'));
		mkdirSync(at('rootfs/opt'));
		mkdirSync(at('rootfs/etc/systemd/system/multi-user.target.wants'));
		for (const unit of ['ssh', 'cron', 'postfix', 'networking']) symlinkSync(`/usr/lib/systemd/system/${unit}.service`, at(`rootfs/etc/systemd/system/multi-user.target.wants/${unit}.service`));
		write(at('rootfs/etc/ssl/certs/ca-certificates.crt'), 'CAs');
		write(at('rootfs/etc/apt/sources.list.d/debian.sources'), 'URIs: http://security.debian.org\n\nURIs: http://deb.debian.org/debian\n');
		write(at('rootfs/etc/apt/sources.list.d/other.list'), 'deb http://example.org/debian stable main\n');
		write(at('rootfs/etc/shadow'), 'root:*:20000:0:99999:7:::\ndaemon:*:20000:0:99999:7:::\n', 0o640);
		program('id', 'echo 0');
		program('stat', `echo ${uid}`);
		// macOS and Linux name the group differently, and only root may give files away.
		program('install', 'args=(); while [ $# -gt 0 ]; do case "$1" in -o|-g) shift ;; *) args+=("$1") ;; esac; shift; done; exec /usr/bin/install "${args[@]}"');
		program('chown', 'exit 0');
		if (OPENSSL !== 'openssl') symlinkSync(OPENSSL, at('bin/openssl'));
		program('curl', 'while [ $# -gt 1 ]; do [ "$1" = -o ] && out=$2; shift; done; cp "$D/files/${1##*/}" "$out" 2>/dev/null || exit 22');
		program('pvesh', `case "$2" in /cluster/nextid) case "$4" in '') echo '"117"' ;; 104) echo 'guest ID 104 is already in use' >&2; exit 255 ;; *) echo "$4" ;; esac ;; /cluster/status) echo '[{"type":"cluster","name":"z"},{"type":"node","ip":"192.168.1.12","local":0},{"type":"node","ip":"192.168.1.11","local":1}]' ;; esac`);
		program('pvesm', `echo 'Name Type Status Total Used Available %'
case "$3" in rootdir) echo 'nas nfs active 9 1 9000 1%'; echo 'alt lvmthin inactive 9 1 9999 1%'; echo 'klein lvmthin active 9 1 10 1%'; echo 'ssd lvmthin active 9 1 500 1%' ;; vztmpl) echo 'local dir active 9 1 8 1%' ;; esac`);
		program('pveam', `case "$1" in available) printf 'system debian-12-standard_12.7-1_amd64.tar.zst\\nsystem debian-13-standard_13.1-2_amd64.tar.zst\\nsystem debian-13-standard_13.6-1_amd64.tar.zst\\nsystem debian-13-standard_13.6-1_arm64.tar.zst\\n' ;; esac`);
		program('pveum', `case "$1 $2 $3" in "user token add") echo '{"full-tokenid":"undryx-server@pve!app-117","value":"${SECRET}"}' ;; "user token list") cat "$D/tokens" ;; "role list --output-format") cat "$D/roles" ;; "user list --output-format") cat "$D/users" ;; esac`);
		program('pct', `umask >> "$D/umasks"; case "$1" in mount) [ ! -f "$D/kaputt" ] || exit 1; echo "mounted CT $2 in '$D/rootfs'" ;; esac`);
		write(at('tokens'), '[]');
		write(at('roles'), '[{"roleid":"PVEAdmin"}]');
		write(at('users'), '[{"userid":"root@pam"}]');
	});
	const PASSWORD = ' Gehe1m & $(x) ';
	const install = (...args: string[]) => installWith(`${args.includes('--vmid') ? '' : '\n'}${PASSWORD}\n${PASSWORD}\n`, ...args);
	const installWith = (input: string, ...args: string[]) => run(input, ['--lang', 'de', ...args]);
	const run = (input: string, args: string[], env: Record<string, string> = {}) => {
		// The same way as in the instructions
		const script = readFileSync(join(REPO, 'deploy/install.sh'), 'utf8');
		return spawnSync('bash', ['-c', `umask 077\n${script}`, '--', ...args], {
			encoding: 'utf8',
			input,
			env: { ...process.env, PATH: `${at('bin')}:${process.env.PATH}`, PVE_DIR: at('pve'), ...env }
		});
	};

	it('legt den Container fertig eingerichtet an, aber startet ihn nicht', () => {
		const result = install('https://github.com/jemand/projekt.git');
		expect(result.stderr).toBe('Debian-Vorlage herunterladen …\n');
		expect(result.status).toBe(0);
		expect(result.stdout).toContain('AUSGESCHALTET');
		expect(calls()).toContain('https://github.com/jemand/projekt/releases/latest/download/proxmoxmanager-linux-amd64.tar.gz');
		expect(calls()).toMatch(/pct create 117 local:vztmpl\/debian-13-standard_13\.6-1_amd64\.tar\.zst .*--unprivileged 1 .*--rootfs ssd:8 .*--start 0/);
		expect(calls()).not.toMatch(/pct (start|exec|destroy)/);
		expect(calls().trim().split('\n').at(-1)).toBe('pct unmount 117');

		const env = readFileSync(at('rootfs/etc/proxmoxmanager/env'), 'utf8');
		const values = Object.fromEntries(env.split('\n').filter((line) => /^[A-Z]/.test(line)).map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]));
		expect(values).toMatchObject({ PVE_TOKEN_ID: 'undryx-server@pve!app-117', PVE_TOKEN_SECRET: SECRET, OWN_VMID: '117' });
		const config = loadConfig({ ...values, PVE_CA_FILE: at('pve/pve-root-ca.pem') });
		expect(config.proxmox?.urls.map(String)).toEqual(['https://192.168.1.11:8006/', 'https://192.168.1.12:8006/']);
		expect(config).toMatchObject({ ownVmid: 117, appCaFile: '/etc/proxmoxmanager/certs/ca.crt' });
		expect(statSync(at('rootfs/etc/proxmoxmanager/env')).mode & 0o077).toBe(0);

		// With a stricter mask, Proxmox creates folders that the container cannot enter.
		expect(new Set(readFileSync(at('umasks'), 'utf8').trim().split('\n'))).toEqual(new Set(['0022']));
		expect(statSync(at('rootfs/etc/proxmoxmanager')).mode & 0o777).toBe(0o700);
		expect(statSync(at('rootfs/etc/proxmoxmanager/first-login')).mode & 0o777).toBe(0o600);
		expect(existsSync(at('rootfs/etc/systemd/system/container-getty@1.service.d'))).toBe(false);
		expect(readFileSync(at('rootfs/etc/ssh/sshd_config.d/proxmoxmanager.conf'), 'utf8')).toBe('PermitRootLogin prohibit-password\nPasswordAuthentication no\nDisableForwarding yes\n');

		const password = readFileSync(at('rootfs/etc/proxmoxmanager/first-login'), 'utf8');
		expect(password).toMatch(/^[0-9a-f]{20}$/);
		expect(result.stdout).toContain(password);
		expect(result.stdout).not.toContain(SECRET);
		expect(readFileSync(at('rootfs/etc/proxmoxmanager/repo'), 'utf8')).toBe('jemand/projekt\n');
		expect(readlinkSync(at('rootfs/opt/proxmoxmanager/current'))).toBe('releases/1.2.3');
		expect(readlinkSync(at('rootfs/etc/systemd/system/multi-user.target.wants/proxmoxmanager.service'))).toBe('/etc/systemd/system/proxmoxmanager.service');
		for (const command of ['update', 'undryx-password', 'undryx-agent', 'undryx-tidy', 'undryx-aufraeumen', 'proxmoxmanager-password', 'proxmoxmanager-agent', 'proxmoxmanager-tidy', 'proxmoxmanager-aufraeumen']) expect(statSync(at('rootfs/usr/local/bin', command)).mode & 0o777).toBe(0o755);
		// The app starts what waits for its button, and both agree on the file.
		const unit = (name: string) => readFileSync(at('rootfs/etc/systemd/system', name), 'utf8');
		expect(unit('proxmoxmanager.service')).toContain('Wants=proxmoxmanager-update.path');
		for (const name of ['path', 'service']) expect(unit(`proxmoxmanager-packages.${name}`)).toContain('packages-request');
		expect(unit('proxmoxmanager-update.path')).toContain(`PathExists=${values.DATA_DIR}/update-request`);
		expect(unit('proxmoxmanager-update.service')).toContain('STATUS_FILE=/run/proxmoxmanager-update/status.json');
	});
	it('gibt dem Token nur die nötigen Rechte und nutzt Vorhandenes weiter', () => {
		expect(install().status).toBe(0);
		expect(calls()).toContain('pveum role add UndryxServer --privs VM.Audit Sys.Audit Datastore.Audit VM.PowerMgmt\n');
		expect(calls()).toContain('pveum acl modify / --tokens undryx-server@pve!app-117 --roles UndryxServer\n');

		rmSync(at('rootfs/opt/proxmoxmanager'), { recursive: true });
		write(at('calls'), '');
		write(at('roles'), '[{"roleid":"UndryxServer"}]');
		write(at('users'), '[{"userid":"undryx-server@pve"}]');
		write(at('tokens'), '[{"tokenid":"app-117"},{"tokenid":"app"}]');
		expect(install('--storage', 'nas', '--vmid', '117', '--bridge', 'vmbr1').status).toBe(0);
		expect(calls()).not.toMatch(/pveum (role|user) add/);
		expect(calls().match(/pveum user token remove .*/g)).toEqual(['pveum user token remove undryx-server@pve app-117']);
		expect(calls()).toMatch(/--rootfs nas:8 .*bridge=vmbr1/);
	});
	it('räumt nach einem Fehler nur das Eigene weg', () => {
		write(at('kaputt'), '');
		expect(install().status).not.toBe(0);
		expect(calls()).toContain('pct destroy 117');
		expect(calls()).toContain('pveum user token remove undryx-server@pve app-117');
	});
	it('legt bei falscher Prüfsumme oder ohne Release nichts an', () => {
		write(at('files', `${ASSET}.sha256`), `${'0'.repeat(64)}  ${ASSET}\n`);
		expect(install().stderr).toContain('Prüfsumme');
		rmSync(at('files', ASSET));
		expect(install().stderr).toContain('Ist das Projekt öffentlich');
		expect(calls()).not.toMatch(/pct|pveum/);
	});
	it.each([[['--vmid', '1; reboot']], [['https://github.com/a/b/c']], [['https://example.org/a/b']], [['--storage', '$(x)']], [['--loeschen']], [['--lang', 'xx']], [['--lang', 'en de']], [['--lang']]])('lehnt %j ab', (args) => {
		expect(install(...args).status).toBe(1);
		expect(existsSync(at('calls'))).toBe(false);
	});
	it('schaltet ab, was die Vorlage startet und die App nicht braucht, sonst nichts', () => {
		expect(install().status).toBe(0);
		const started = readdirSync(at('rootfs/etc/systemd/system/multi-user.target.wants'));
		for (const unit of ['ssh', 'cron', 'postfix']) expect(started).not.toContain(`${unit}.service`);
		expect(started).toContain('networking.service');
		const preset = readFileSync(at('rootfs/etc/systemd/system-preset/00-proxmoxmanager.preset'), 'utf8').trim().split('\n');
		for (const unit of ['ssh.service', 'ssh.socket', 'postfix.service', 'cron.service', 'man-db.timer']) expect(preset).toContain(`disable ${unit}`);
		expect(readFileSync(at('rootfs/etc/profile.d/proxmoxmanager-timeout.sh'), 'utf8')).toContain('\nTMOUT=900\n');
		expect(preset.every((line) => /^disable [a-z0-9_-]+\.(service|socket|path|timer)$/.test(line))).toBe(true);
	});
	it('holt die Pakete von Debian über https und lässt fremde Quellen, wie sie sind', () => {
		expect(install().status).toBe(0);
		const sources = at('rootfs/etc/apt/sources.list.d');
		expect(readdirSync(sources).sort()).toEqual(['debian.sources', 'other.list']);
		expect(readFileSync(join(sources, 'debian.sources'), 'utf8')).toBe('URIs: https://security.debian.org\n\nURIs: https://deb.debian.org/debian\n');
		expect(readFileSync(join(sources, 'other.list'), 'utf8')).toContain('http://example.org');

		// Without these, https could not work.
		rmSync(at('rootfs/opt/proxmoxmanager'), { recursive: true });
		rmSync(at('rootfs/etc/ssl/certs/ca-certificates.crt'));
		write(join(sources, 'debian.sources'), 'URIs: http://deb.debian.org/debian\n');
		expect(install().status).toBe(0);
		expect(readFileSync(join(sources, 'debian.sources'), 'utf8')).toBe('URIs: http://deb.debian.org/debian\n');
	});
	it('erkennt eigene Aufgaben für Cron, aber nicht die Minuten, die Proxmox auswürfelt', () => {
		const code = /^own_jobs\(\) \{[^]*?^\}$/m.exec(readFileSync(join(REPO, 'deploy/container/tidy.sh'), 'utf8'))![0].replaceAll('/etc/crontab', at('crontab')).replaceAll('/var/spool', at('spool')).replaceAll(/\/etc\/(cron\.\w+\/\*)/g, `${at('etc')}/$1`);
		const own = (...lines: string[]) => {
			write(at('crontab'), ['# /etc/crontab: system-wide crontab', 'SHELL=/bin/sh', '#PATH=/usr/bin', '', '41 *\t* * *\troot\tcd / && run-parts --report /etc/cron.hourly', '3 6\t* * *\troot\ttest -x /usr/sbin/anacron || { cd / && run-parts --report /etc/cron.daily; }', '#', ...lines, ''].join('\n'));
			return spawnSync('sh', ['-c', `dpkg() { return 1; }\n${code}\nown_jobs`]).status === 0;
		};
		expect(own()).toBe(false);
		expect(own('0 3 * * * root /root/backup.sh')).toBe(true);
		expect(own('0 3 * * * root run-parts --report /etc/cron.daily; /root/backup.sh')).toBe(true);
		write(at('spool/cron/crontabs/root'), '0 3 * * * true\n');
		expect(own()).toBe(true);
		rmSync(at('spool'), { recursive: true });
		write(at('etc/cron.d/mine'), '0 3 * * * root true\n');
		expect(own()).toBe(true);
	});
	it('erlaubt der App im Container jede Datei, die sie dort braucht', () => {
		const unit = readFileSync(join(REPO, 'deploy/container/proxmoxmanager.service'), 'utf8');
		const allowed = (kind: string) => [...unit.matchAll(new RegExp(`--allow-fs-${kind}=(\\S+)`, 'g'))].map((match) => match[1]!);
		const covers = (rules: string[], path: string) => rules.some((rule) => (rule.endsWith('*') ? path.startsWith(rule.slice(0, -1)) : path === rule));
		const code = readFileSync('src/lib/server/services/index.ts', 'utf8');
		const used = [...code.matchAll(/'(\/(?:etc|run|var|opt|usr|proc)\/[^']+)'/g)].map((match) => match[1]!);
		expect(used.length).toBeGreaterThan(4);
		expect(install().status).toBe(0);
		const env = readFileSync(at('rootfs/etc/proxmoxmanager/env'), 'utf8');
		const files = [...env.matchAll(/^\w+_(?:FILE|DIR)=(\S+)$/gm)].map((match) => match[1]!);
		expect(files.length).toBeGreaterThan(4);
		for (const path of [...used, ...files]) expect(covers(allowed('read'), path), path).toBe(true);
		// It writes only its own data.
		expect(allowed('write').every((rule) => rule.startsWith('/var/lib/proxmoxmanager'))).toBe(true);
		expect(unit).not.toContain('--allow-child-process');
	});
	it('setzt das Root-Passwort nur als Hash und zeigt es nirgends', () => {
		const result = install();
		const shadow = readFileSync(at('rootfs/etc/shadow'), 'utf8').split('\n');
		const [name, hash, day] = shadow[0]!.split(':');
		expect(name).toBe('root');
		expect(hash).toMatch(/^\$6\$[^$]+\$[A-Za-z0-9./]{86}$/);
		const again = execFileSync(OPENSSL, ['passwd', '-6', '-salt', hash!.split('$')[2]!, '-stdin'], { input: `${PASSWORD}\n`, encoding: 'utf8' });
		expect(again.trim()).toBe(hash);
		// A 0 would force a new password at the first login.
		expect(Number(day)).toBeGreaterThan(20000);
		expect(shadow.slice(1)).toEqual(['daemon:*:20000:0:99999:7:::', '']);
		expect(statSync(at('rootfs/etc/shadow')).mode & 0o777).toBe(0o640);
		for (const text of [result.stdout, result.stderr, calls()]) {
			expect(text).not.toContain('Gehe1m');
			expect(text).not.toContain(hash);
		}
	});
	it('fragt so lange, bis Nummer und Passwort passen', () => {
		const result = installWith('abc\n104\n150\nkurz\nlanggenug1\nlanggenug2\nlanggenug1\nlanggenug1\n');
		expect(result.status).toBe(0);
		for (const text of ['[117]', 'eine Zahl ab 100', '104 ist schon vergeben', '8 bis 128 Zeichen', 'sind verschieden']) expect(result.stdout).toContain(text);
		expect(calls()).toMatch(/pct create 150 /);
		expect(readFileSync(at('rootfs/etc/proxmoxmanager/env'), 'utf8')).toContain('OWN_VMID=150\n');
	});
	it('fragt zuerst nach der Sprache und merkt sie sich im Container', () => {
		const list = 'Language:\n  1  English\n  2  Deutsch\n';
		const kept = () => readFileSync(at('rootfs/etc/proxmoxmanager/language'), 'utf8');
		// Anything else is asked again.
		const german = run(`3\nde\n2\n\n${PASSWORD}\n${PASSWORD}\n`, [], { LC_ALL: 'en_US.UTF-8' });
		expect(german.stdout.startsWith(`${list}[1]: [1]: [1]: Nummer des Containers`)).toBe(true);
		expect(german.status).toBe(0);
		expect(kept()).toBe('de\n');

		rmSync(at('rootfs/opt/proxmoxmanager'), { recursive: true });
		const english = run(`\n\n${PASSWORD}\n${PASSWORD}\n`, [], { LC_ALL: 'C' });
		expect(english.stderr).toBe('Downloading the Debian template …\n');
		expect(english.stdout).toContain('SWITCHED OFF');
		expect(english.stdout).toContain(`Password:  ${readFileSync(at('rootfs/etc/proxmoxmanager/first-login'), 'utf8')}\n`);
		expect(english.stdout).not.toMatch(/[äöüß„]|\b(Passwort|und|wird)\b/);
		expect(kept()).toBe('en\n');
		// Both names of the command are there.
		for (const name of ['undryx-password', 'undryx-passwort', 'proxmoxmanager-password', 'proxmoxmanager-passwort']) expect(statSync(at(`rootfs/usr/local/bin/${name}`)).mode & 0o777).toBe(0o755);
	});
	it('schlägt die Sprache der Shell vor, sonst Englisch', () => {
		for (const [LC_ALL, number] of [['de_DE.UTF-8', 2], ['en_US.UTF-8', 1], ['fr_FR.UTF-8', 1], ['C.UTF-8', 1]] as const) {
			expect(run('', [], { LC_ALL }).stdout).toContain(`[${number}]: `);
		}
		// Where German is not installed, bash itself complains first, as on GitHub.
		expect(run('', ['--foo'], { LC_ALL: 'de_DE.UTF-8' }).stderr).toMatch(/^(bash: warning: .*\n)*Abbruch: Unbekannte Angabe: --foo\n$/);
	});
	it('legt ohne Eingabe oder mit vergebener Nummer nichts an', () => {
		for (const input of ['', '\n', '\nlanggenug1\n']) {
			const result = installWith(input);
			expect(result.status).toBe(1);
			expect(result.stderr).toContain('direkt in der Shell');
		}
		expect(install('--vmid', '104').stderr).toContain('schon vergeben');
		expect(calls()).not.toMatch(/pct|pveum|curl/);
	});
});

describe('Texte in der Konsole', () => {
	const scripts = { 'deploy/install.sh': 'text|stop', 'helper/deploy/install.sh': 'text|stop', 'deploy/container/texts.sh': 'text' };
	it.each(Object.entries(scripts))('%s hat in jeder Sprache der App alle Texte', (file, callers) => {
		const code = readFileSync(join(REPO, file), 'utf8');
		const users = file.endsWith('texts.sh') ? ['profile', 'password', 'update', 'agent', 'tidy'].map((name) => readFileSync(join(REPO, `deploy/container/${name}.sh`), 'utf8')).join('\n') : code;
		const used = [...users.matchAll(new RegExp(`\\b(?:${callers}) ([a-z_]+)`, 'g'))].map((match) => match[1]!).filter((name) => name !== 'abort' || code.includes('abort)'));
		expect(used.length).toBeGreaterThan(4);
		const of = Object.fromEntries([...code.matchAll(/^text_(\w+)\(\) \{.*\n([^]*?)\n\}$/gm)].map(([, id, body]) => [id, [...body!.matchAll(/^\t([a-z_]+)\)/gm)].map((match) => match[1]!)]));
		expect(Object.keys(of).sort()).toEqual(languageList.map(({ id }) => id).sort());
		for (const { id } of languageList) {
			expect(code).toMatch(new RegExp(`^LANGUAGES=.*\\b${id}\\b`, 'm'));
			expect(of[id]).toEqual(of.de);
			for (const name of used) expect(of[id], name).toContain(name);
		}
	});
	it('folgt im Container der Sprache der Installation, ohne Angabe bleibt es Deutsch', () => {
		const code = readFileSync(join(REPO, 'deploy/container/texts.sh'), 'utf8').replace('/etc/proxmoxmanager/language', join(dir, 'language'));
		const said = () => execFileSync('sh', ['-c', `${code}\ntext running 1.1.0 192.168.1.50; text commands`], { encoding: 'utf8' });
		expect(said()).toMatch(/^Undryx Server 1\.1\.0 läuft unter https:\/\/192\.168\.1\.50\n[^]*undryx-passwort/);
		write(join(dir, 'language'), 'en\n');
		expect(said()).toMatch(/ is running at [^]*undryx-password/);
		write(join(dir, 'language'), 'xx; reboot\n');
		expect(said()).toContain('is running at');
	});
	it.each([['en', 'Done. admin can sign in now.', 'The passwords are different.'], ['de', 'Fertig. admin kann sich jetzt anmelden.', 'Die Passwörter sind verschieden.'], ['', 'Fertig.', 'verschieden']])('setzt das Passwort der App, Sprache „%s“', (APP_LANGUAGE, done, different) => {
		const set = (again: string) => spawnSync(process.execPath, ['scripts/set-password.ts'], { encoding: 'utf8', input: `admin\nlang-genug-1234\n${again}\n`, env: { ...process.env, DATA_DIR: dir, APP_LANGUAGE } });
		expect(set('lang-genug-1235').stderr).toContain(different);
		expect(set('lang-genug-1234').stdout).toContain(done);
	});
	it('lehnt ein häufiges Passwort ab, ohne etwas zu speichern', () => {
		const { status, stderr } = spawnSync(process.execPath, ['scripts/set-password.ts'], { encoding: 'utf8', input: 'admin\nQwerty123456\nQwerty123456\n', env: { ...process.env, DATA_DIR: dir, APP_LANGUAGE: 'en' } });
		expect(status).toBe(1);
		expect(stderr).toContain('too common');
		expect(existsSync(join(dir, 'app.db'))).toBe(false);
	});
});

describe('Zertifikat', () => {
	it('gilt für die eigene IP, und die CA nur im Heimnetz', () => {
		const make = (ip: string) => execFileSync('sh', ['scripts/make-cert.sh', ip, dir], { stdio: 'pipe' });
		make('192.168.7.50');
		const read = (name: string) => new X509Certificate(readFileSync(join(dir, name)));
		expect(read('app.crt').checkIP('192.168.7.50')).toBeTruthy();
		expect(read('app.crt').checkIP('127.0.0.1')).toBeTruthy();
		const verify = () => spawnSync('openssl', ['verify', '-CAfile', join(dir, 'ca.crt'), join(dir, 'app.crt')]).status;
		expect(verify()).toBe(0);
		const before = read('ca.crt').fingerprint256;
		make('8.8.8.8');
		expect(read('ca.crt').fingerprint256).toBe(before);
		expect(verify()).not.toBe(0);
	});
});

describe('Text eines Releases', () => {
	const notes = (changelog: string, tag = 'v1.1.0') => {
		write(join(dir, 'deploy/release-notes.sh'), readFileSync(join(REPO, 'deploy/release-notes.sh'), 'utf8'));
		write(join(dir, 'CHANGELOG.md'), changelog);
		cpSync('src/lib/i18n', join(dir, 'app/src/lib/i18n'), { recursive: true });
		return spawnSync('sh', [join(dir, 'deploy/release-notes.sh'), tag], { encoding: 'utf8' });
	};
	const parts = languageList.map(({ name }) => `### ${name}\n\n- ${name} 1.1.0\n`);

	it('besteht aus dem Abschnitt der Version, mit jeder Sprache der App', () => {
		const { status, stdout } = notes(`# Changes\n\n## v1.2.0\n\n- später\n\n## v1.1.0\n\n${parts.join('\n')}\n## v1.0.0\n\n- früher\n`);
		expect(status).toBe(0);
		expect(stdout.trim()).toBe(parts.join('\n').trim());
	});
	it('gilt bei einer Beta für die fertige Version, wenn es keinen eigenen Abschnitt gibt', () => {
		const text = parts.join('\n');
		expect(notes(`## v1.1.0\n\n${text}`, 'v1.1.0-beta.2').stdout.trim()).toBe(text.trim());
		expect(notes(`## v1.1.0\n\nfalsch\n\n## v1.1.0-beta.2\n\n${text}`, 'v1.1.0-beta.2').stdout.trim()).toBe(text.trim());
		expect(notes(`## v1.0.0\n\n${text}`, 'v1.1.0-beta.2').status).toBe(1);
	});
	it('fehlt eine Sprache oder der Abschnitt, gibt es kein Release', () => {
		for (const [index, { name }] of languageList.entries()) {
			const { status, stdout, stderr } = notes(`## v1.1.0\n\n${parts.toSpliced(index, 1).join('\n')}`);
			expect(status).toBe(1);
			expect(stdout).toBe('');
			expect(stderr).toContain(`### ${name}`);
		}
		expect(notes('## v1.0.0\n\n- früher\n').status).toBe(1);
	});
});

describe('Befehl „update“', () => {
	let server: Server;
	let web: string;
	let latest: { tag: string; status?: number };
	let list: object[];
	let commands: string[];
	let said: string[];
	let reported: string[];
	const files = new Map<string, Buffer | string>();
	const base = () => join(dir, 'opt');
	const version = () => readFileSync(join(base(), 'current/VERSION'), 'utf8').trim();

	beforeAll(async () => {
		server = createServer((req, res) => {
			if (req.url === '/repos/a/b/releases/latest') return void res.writeHead(latest.status ?? 200).end(JSON.stringify({ tag_name: latest.tag }));
			if (req.url === '/repos/a/b/releases?per_page=50') return void res.writeHead(200).end(JSON.stringify(list));
			const file = files.get(req.url ?? '');
			res.writeHead(file ? 200 : 404).end(file);
		});
		await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
		web = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	});
	afterAll(() => void server.close());
	beforeEach(() => {
		commands = [];
		list = [];
		said = [];
		reported = [];
		files.clear();
		for (const old of ['1.0.0', '0.9.0']) write(join(base(), 'releases', old, 'VERSION'), old);
		write(join(base(), 'releases/1.0.0/helper.sha256'), 'alt');
		write(join(base(), 'releases/1.0.0/container/release-key.txt'), `# Test\n${key.publicKey}\n`);
		symlinkSync('releases/1.0.0', join(base(), 'current'));
		write(join(dir, 'conf/repo'), 'a/b\n');
		write(join(dir, 'conf/env'), 'PORT=443\nHELPERS=pve-1=https://192.168.1.11:8010\n');
		write(join(dir, 'data/app.db'), 'alte Daten');
		write(join(dir, 'data/app.db-wal'), 'alt');
	});
	/** Signs like deploy/sign.mjs. */
	function signSums(tag: string, sum: string, version = tag.replace(/^v/, ''), by = secretKey) {
		const sums = Buffer.from(`ProxmoxManager ${version}\n${sum}`);
		files.set(`/a/b/releases/download/${tag}/SHA256SUMS`, sums);
		files.set(`/a/b/releases/download/${tag}/SHA256SUMS.sig`, sign(null, sums, by));
	}
	function publish(tag: string, content = tag, nodeWorks = true) {
		const archive = join(dir, 'neu.tar.gz');
		const sum = pack(archive, content.replace(/^v/, ''), nodeWorks);
		latest = { tag };
		files.set(`/a/b/releases/download/${tag}/${ASSET}`, readFileSync(archive));
		signSums(tag, sum);
		return sum;
	}
	const run = (healthy: (() => Promise<void>) | null = () => Promise.resolve()) =>
		update({
			base: base(),
			conf: join(dir, 'conf'),
			data: join(dir, 'data'),
			api: web,
			web,
			...(healthy && { healthy }),
			say: (text: string) => said.push(text),
			report: (state: string, { step = '', to = '' }: { step?: string; to?: string }) => void reported.push([state, step, to].filter(Boolean).join(' ')),
			run: (command: string, ...args: string[]) => {
				commands.push([command, ...args].join(' '));
				return command === 'sh' || command === 'systemctl' ? '' : execFileSync(command, args, { encoding: 'utf8' });
			}
		});

	it('holt die neueste Version, sichert die Datenbank und behält eine alte Version', async () => {
		publish('v1.1.0');
		expect(await run()).toBe('1.1.0');
		expect(version()).toBe('1.1.0');
		expect(lstatSync(join(base(), 'current')).isSymbolicLink()).toBe(true);
		expect(readdirSync(join(base(), 'releases')).sort()).toEqual(['1.0.0', '1.1.0']);
		expect(readFileSync(join(dir, 'data/backup/app.db'), 'utf8')).toBe('alte Daten');
		const order = ['systemctl stop', 'cp -a', 'container/apply.sh', 'systemctl daemon-reload', 'systemctl start'].map((part) => commands.findIndex((entry) => entry.includes(part)));
		expect(order).toEqual([...order].sort((a, b) => a - b));
		expect(order[0]).toBeGreaterThan(0);
		expect(said.join()).toContain('Update Agent hat sich auch geändert');
		expect(reported).toEqual(['running download', 'running 1.1.0', 'running backup', 'running restart', 'running verify', 'done']);
	});
	it('erkennt über das eigene Zertifikat, dass die App wieder läuft', async () => {
		const certs = join(dir, 'conf/certs');
		execFileSync('sh', ['scripts/make-cert.sh', '192.168.7.50', certs], { stdio: 'pipe' });
		const asked: (string | undefined)[] = [];
		const app = createHttps({ cert: readFileSync(join(certs, 'app.crt')), key: readFileSync(join(certs, 'app.key')) }, (req, res) => {
			asked.push(req.url);
			res.end();
		});
		await new Promise<void>((done) => app.listen(0, '127.0.0.1', done));
		write(join(dir, 'conf/env'), `PORT=${(app.address() as AddressInfo).port}\n`);
		publish('v1.1.0');
		try {
			expect(await run(null)).toBe('1.1.0');
			expect(asked).toEqual(['/login']);
		} finally {
			app.close();
		}
	});
	it('spricht die Sprache der Installation', async () => {
		write(join(dir, 'conf/language'), 'en\n');
		publish('v1.1.0');
		expect(await run()).toBe('1.1.0');
		expect(said).toEqual(['Updating from 1.0.0 to 1.1.0', 'Downloading and checking …', 'Backing up the database and restarting …', 'Done. Undryx Server 1.1.0 is running.', expect.stringContaining('The Update Agent has changed too.')]);
		// Written by hand, so it can be anything.
		write(join(dir, 'conf/language'), 'constructor');
		said = [];
		await run();
		expect(said).toEqual(['Undryx Server is up to date (1.1.0).']);
	});
	it('ändert nichts, wenn es nichts Neueres gibt', async () => {
		for (const tag of ['v1.0.0', 'v0.9.9']) {
			latest = { tag };
			expect(await run()).toBe('1.0.0');
		}
		expect(commands).toEqual([]);
	});
	it('nimmt Betas nur mit dem Schalter in der App', async () => {
		publish('v1.1.0-beta.2');
		list = [
			{ tag_name: 'v1.1.0-beta.1', draft: false, prerelease: true },
			{ tag_name: 'v1.1.0-beta.2', draft: false, prerelease: true },
			{ tag_name: 'v1.1.0', draft: true, prerelease: false },
			{ tag_name: 'v1.2.0', draft: false, prerelease: true },
			{ tag_name: '../../etc', draft: false, prerelease: false },
			{ tag_name: 'v1.0.0', draft: false, prerelease: false }
		];
		latest = { tag: 'v1.0.0' };
		expect(await run()).toBe('1.0.0');
		// Even if a beta were published as the latest release by mistake
		latest = { tag: 'v1.1.0-beta.2' };
		await expect(run()).rejects.toThrow(/no valid version/);
		expect(version()).toBe('1.0.0');

		write(join(dir, 'data/beta-channel'), '');
		expect(await run()).toBe('1.1.0-beta.2');
		expect(version()).toBe('1.1.0-beta.2');
		expect(await run()).toBe('1.1.0-beta.2');

		// The package brings the real key, but the next release is signed for the test again.
		write(join(base(), 'current/container/release-key.txt'), `${key.publicKey}\n`);
		// Switched off, the beta stays until the final version is there.
		rmSync(join(dir, 'data/beta-channel'));
		latest = { tag: 'v1.0.0' };
		expect(await run()).toBe('1.1.0-beta.2');
		publish('v1.1.0');
		expect(await run()).toBe('1.1.0');
	});
	it('prüft auch bei einer Beta die Signatur', async () => {
		signSums('v1.1.0-beta.1', publish('v1.1.0-beta.1'), '1.1.0');
		list = [{ tag_name: 'v1.1.0-beta.1', draft: false, prerelease: true }];
		write(join(dir, 'data/beta-channel'), '');
		await expect(run()).rejects.toThrow(/signature/);
		list = [];
		await expect(run()).rejects.toThrow(/no matching release/);
		expect(version()).toBe('1.0.0');
	});
	it('kehrt bei einem Fehlstart samt Datenbank zurück', async () => {
		publish('v1.1.0');
		let first = true;
		const healthy = () => {
			if (!first) return Promise.resolve();
			first = false;
			writeFileSync(join(dir, 'data/app.db'), 'umgebaut');
			writeFileSync(join(dir, 'data/app.db-shm'), 'neu');
			return Promise.reject(new Error('no response'));
		};
		await expect(run(healthy)).rejects.toThrow(/1\.0\.0 is running again.*no response/);
		expect(version()).toBe('1.0.0');
		expect(readFileSync(join(dir, 'data/app.db'), 'utf8')).toBe('alte Daten');
		expect(existsSync(join(dir, 'data/app.db-shm'))).toBe(false);
		// Without the reset, systemd refuses the start after too many crashes of the new version.
		expect(commands.slice(-2)).toEqual(['systemctl reset-failed proxmoxmanager.service', 'systemctl start proxmoxmanager.service']);
		expect(reported.at(-1)).toBe('running back');
	});
	it.each<[string, () => void, RegExp]>([
		['falscher Prüfsumme', () => {
			publish('v1.1.0');
			signSums('v1.1.0', `${'0'.repeat(64)}  ${ASSET}\n`);
		}, /checksum/],
		['fremder Signatur', () => signSums('v1.1.0', publish('v1.1.0'), '1.1.0', openKey(makeKey('jemand anderes').file, 'jemand anderes')), /signature/],
		['Signatur einer anderen Version', () => signSums('v1.1.0', publish('v1.1.0'), '1.0.9'), /signature/],
		['fehlender Signatur', () => {
			publish('v1.1.0');
			files.delete('/a/b/releases/download/v1.1.0/SHA256SUMS.sig');
		}, /signature/],
		['Signatur ohne das Paket', () => {
			publish('v1.1.0');
			signSums('v1.1.0', '');
		}, /signature/],
		['falschem Inhalt', () => publish('v1.1.0', 'v1.0.5'), /different version/],
		['kaputtem Node.js', () => publish('v1.1.0', 'v1.1.0', false), /./],
		['fehlendem Paket', () => {
			publish('v1.1.0');
			files.delete(`/a/b/releases/download/v1.1.0/${ASSET}`);
		}, /no matching release/],
		['privatem Projekt', () => void (latest = { tag: '', status: 404 }), /not public/],
		['GitHub-Limit', () => void (latest = { tag: '', status: 403 }), /in an hour/],
		['seltsamem Tag', () => void (latest = { tag: '../../etc' }), /no valid version/]
	])('lässt bei %s alles, wie es ist', async (_name, prepare, message) => {
		prepare();
		await expect(run()).rejects.toThrow(message);
		expect(version()).toBe('1.0.0');
		expect(commands.some((command) => command.startsWith('systemctl'))).toBe(false);
		expect(readdirSync(join(base(), 'releases')).sort()).toEqual(['0.9.0', '1.0.0']);
	});
	it('vergleicht Versionen als Zahlen', () => {
		expect(isNewer('1.10.0', '1.9.9')).toBe(true);
		expect(isNewer('v2.0.0', '2.0.0')).toBe(false);
		const order = ['1.9.0', '1.10.0-beta.1', '1.10.0-beta.2', '1.10.0-beta.10', '1.10.0', '1.10.1-beta.1'];
		for (const [i, a] of order.entries()) {
			for (const [j, b] of order.entries()) {
				expect(isNewer(a, b)).toBe(i > j);
				// The app and the service must agree.
				expect(compareVersions(a, b) > 0).toBe(i > j);
			}
		}
		expect(() => isNewer('neu', '1.0.0')).toThrow();
	});
});
