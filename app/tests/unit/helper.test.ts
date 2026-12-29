import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loadConfig, type HelperConfig } from '../../src/lib/server/config.ts';
import { createRealHelper } from '../../src/lib/server/helper/real.ts';
import { internalAddress } from '../../src/lib/server/services/input.ts';

const TOKEN = 'ab'.repeat(32);
const dir = mkdtempSync(join(tmpdir(), 'proxmoxmanager-helper-'));
let server: Server;
let ca: string;
let url: URL;
let answer: { status: number; body: string };
let requests: { method?: string; url?: string; auth?: string; body: string }[] = [];

beforeAll(async () => {
	execFileSync('sh', ['scripts/make-cert.sh', '127.0.0.1', dir]);
	ca = readFileSync(join(dir, 'ca.crt'), 'utf8');
	server = createServer({ cert: readFileSync(join(dir, 'app.crt')), key: readFileSync(join(dir, 'app.key')) }, (req, res) => {
		const entry = { method: req.method, url: req.url, auth: req.headers.authorization, body: '' };
		requests.push(entry);
		req.on('data', (chunk) => (entry.body += String(chunk)));
		req.on('end', () => res.writeHead(answer.status).end(answer.body));
	});
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
	url = new URL(`https://127.0.0.1:${(server.address() as AddressInfo).port}`);
});
afterAll(() => {
	server.closeAllConnections();
	server.close();
	rmSync(dir, { recursive: true });
});
beforeEach(() => {
	requests = [];
	answer = { status: 200, body: '[]' };
});
const helper = (change: Partial<HelperConfig> = {}) =>
	createRealHelper({ urls: new Map([['a', url]]), tokens: new Map([['a', TOKEN]]), ca, ...change });

describe('Anbindung des Agents', () => {
	it('schickt den Auftrag mit Token und liest ihn zurück', async () => {
		answer = { status: 201, body: '{"id":"0123456789abcdef","type":"update","vmid":101,"backup":"none","state":"running","step":"check","startedAt":5}' };
		const job = await helper().start('a', { type: 'update', vmid: 101, backup: 'none', poolLimit: 85 });
		expect(job).toMatchObject({ id: '0123456789abcdef', state: 'running', snapshot: null, changes: [], endedAt: null });
		expect(requests).toEqual([
			{ method: 'POST', url: '/v1/jobs', auth: `Bearer ${TOKEN}`, body: '{"type":"update","vmid":101,"backup":"none","poolLimit":85}' }
		]);
	});
	it('liest den Stand des Agents, auch wenn ein alter keinen nennt', async () => {
		answer = { status: 200, body: '{"version":"1","build":"abc"}' };
		expect(await helper().build('a')).toBe('abc');
		answer = { status: 200, body: '{"version":"1"}' };
		expect(await helper().build('a')).toBeNull();
		expect(helper().address('a')).toBe('127.0.0.1');
		expect(helper().address('b')).toBeNull();
	});
	it('liest das Log eines Containers', async () => {
		answer = { status: 200, body: '{"text":"bereit\\n"}' };
		expect(await helper().containerLog('a', 101)).toBe('bereit\n');
		expect(requests).toMatchObject([{ method: 'GET', url: '/v1/containers/101/log' }]);
		answer = { status: 200, body: '[]' };
		await expect(helper().containerLog('a', 101)).rejects.toMatchObject({ kind: 'other' });
	});
	it('liest die Pakete des Hosts, und ein alter Agent kennt die Frage nicht', async () => {
		answer = { status: 200, body: '{"vmid":0,"supported":true,"name":"Debian 13","packages":0,"security":0,"checkedAt":5,"incomplete":true,"restart":true}' };
		expect(await helper().hostSystem('a')).toMatchObject({ name: 'Debian 13', list: [], checkedAt: 5, incomplete: true, enterprise: false, restart: true });
		expect(requests).toMatchObject([{ method: 'GET', url: '/v1/host' }]);
		answer = { status: 404, body: '404 page not found\n' };
		await expect(helper().hostSystem('a')).rejects.toMatchObject({ code: 'outdated' });
		answer = { status: 200, body: '[]' };
		expect((await helper().hostSystem('a')).checkedAt).toBeNull();
	});
	it('liest, welche Backup-Dateien es gibt', async () => {
		answer = { status: 200, body: '{"complete":true,"files":[{"vmid":101,"at":5}]}' };
		expect(await helper().backupFiles('a')).toEqual({ complete: true, files: [{ vmid: 101, at: 5 }] });
		expect(requests).toMatchObject([{ method: 'GET', url: '/v1/backups' }]);
		answer = { status: 200, body: '{}' };
		await expect(helper().backupFiles('a')).rejects.toMatchObject({ kind: 'other' });
	});
	it.each([[401, 'wrong_token', 'auth'], [403, 'wrong_address', 'auth'], [409, 'busy', 'refused'], [403, 'own_container', 'refused']])(
		'ordnet %i %s als „%s“ ein',
		async (status, code, kind) => {
			answer = { status, body: JSON.stringify({ error: code, detail: '' }) };
			const error: unknown = await helper().jobs('a').catch((e: unknown) => e);
			expect(error).toMatchObject({ kind, code });
			expect(String(error)).not.toContain(TOKEN);
		}
	);
	it('lehnt ein unbekanntes Zertifikat ab, bevor der Token gesendet wird', async () => {
		await expect(helper({ ca: undefined }).jobs('a')).rejects.toMatchObject({ kind: 'certificate' });
		expect(requests).toEqual([]);
	});
	it('meldet fehlende und ausgefallene Agents', async () => {
		await expect(helper().jobs('b')).rejects.toMatchObject({ kind: 'missing' });
		await expect(helper({ urls: new Map([['a', new URL('https://127.0.0.1:1')]]) }).jobs('a')).rejects.toMatchObject({ kind: 'unreachable', sent: false });
	});
});

describe('Einstellungen des Agents', () => {
	const base = {
		PVE_URLS: 'https://192.168.1.11:8006', PVE_TOKEN_ID: 'app@pve!read',
		PVE_TOKEN_SECRET: '12345678-1234-1234-1234-123456789abc', OWN_VMID: '150'
	};
	it('ist freiwillig, aber dann vollständig', () => {
		expect(loadConfig(base).helper).toBeNull();
		const config = loadConfig({ ...base, HELPERS: 'pve-1=https://192.168.1.11:8010, pve-2=https://192.168.1.12:8010', HELPER_TOKEN: TOKEN });
		expect([...config.helper!.urls.keys()]).toEqual(['pve-1', 'pve-2']);
		expect(() => loadConfig({ ...base, HELPERS: 'pve-1=https://192.168.1.11:8010' })).toThrow(/HELPER_TOKEN/);
	});
	it.each(['https://192.168.1.11:8010', 'pve-1=http://192.168.1.11:8010', 'pve-1=https://a:b@192.168.1.11', 'pve/1=https://x'])('lehnt %s ab', (HELPERS) => {
		expect(() => loadConfig({ ...base, HELPERS, HELPER_TOKEN: TOKEN })).toThrow(/HELPERS/);
	});
	it('nimmt den eigenen Token eines Hosts, sonst den gemeinsamen', () => {
		const HELPERS = 'pve-1=https://192.168.1.11:8010,pve-2=https://192.168.1.12:8010,pve-3=https://192.168.1.13:8010';
		const own = 'cd'.repeat(32);
		const { helper: config } = loadConfig({ ...base, HELPERS, HELPER_TOKENS: ` pve-2=${own}, `, HELPER_TOKEN: TOKEN });
		expect(Object.fromEntries(config!.tokens)).toEqual({ 'pve-1': TOKEN, 'pve-2': own, 'pve-3': TOKEN });
		expect(['pve-1', 'pve-2', 'pve-3', 'pve-4'].map((name) => createRealHelper(config!).sharesToken(name))).toEqual([true, false, true, false]);
		// The shared one is only needed as long as a host uses it.
		expect(() => loadConfig({ ...base, HELPERS, HELPER_TOKENS: `pve-2=${own}` })).toThrow(/HELPER_TOKEN fehlt/);
		expect(loadConfig({ ...base, HELPERS: 'pve-2=https://192.168.1.12:8010', HELPER_TOKENS: `pve-2=${own}` }).helper!.tokens.get('pve-2')).toBe(own);
	});
	it('nennt einen falschen Token nicht in der Meldung', () => {
		const file = join(dir, 'token');
		writeFileSync(file, 'geheim');
		for (const env of [{ HELPER_TOKEN: 'geheim' }, { HELPER_TOKEN_FILE: file }, { HELPER_TOKENS: 'a=geheim' }, { HELPER_TOKENS: 'geheim' }]) {
			expect(() => loadConfig({ ...base, HELPERS: 'a=https://192.168.1.11', ...env })).toThrow(/^(?!.*geheim).*Format/);
		}
	});
});

describe('Adresse für den Funktionscheck', () => {
	it.each(['http://192.168.1.20:8096/', 'https://10.0.0.5/', 'http://172.16.3.4/x', 'http://[fd00::1]/'])('erlaubt %s', (raw) =>
		expect(internalAddress(raw)).toBe(raw));
	it.each([null, '', 'http://example.org/', 'http://8.8.8.8/', 'http://127.0.0.1/', 'http://172.32.0.1/', 'http://192.168.1.20.example.org/', 'http://a:b@192.168.1.20/'])('lehnt %s ab', (raw) =>
		expect(internalAddress(raw)).toBeNull());
});
