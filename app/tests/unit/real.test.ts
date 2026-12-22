import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ProxmoxConfig } from '../../src/lib/server/config.ts';
import { createRealSource } from '../../src/lib/server/proxmox/real.ts';

const SECRET = '12345678-1234-1234-1234-123456789abc';
const dir = mkdtempSync(join(tmpdir(), 'heimnetz-'));
let server: Server;
let ca: string;
let url: URL;
let requests: { method?: string; url?: string; auth?: string; body?: string }[] = [];
let answers: Record<string, unknown> = {};

const base = {
	'/cluster/status': [{ type: 'cluster', name: 'zuhause', quorate: 1 }, { type: 'node', name: 'a' }],
	'/cluster/resources': [
		{ type: 'node', node: 'a', status: 'online', cpu: 0.1, maxcpu: 4, mem: 1, maxmem: 2, uptime: 5 },
		{ type: 'node', node: 'b', status: 'offline' },
		{ type: 'lxc', vmid: 101, node: 'a', name: 'adguard', status: 'running', cpu: 0.02, maxcpu: 1, mem: 5, maxmem: 10, disk: 3, maxdisk: 9, uptime: 60, tags: 'community-script;dns' },
		{ type: 'lxc', vmid: 102, node: 'a', name: 'mealie', status: 'stopped', maxdisk: 9, disk: 0 },
		{ type: 'qemu', vmid: 200, node: 'a', name: 'nas', status: 'running', disk: 0, maxdisk: 9 },
		{ type: 'qemu', vmid: 201, node: 'b', name: 'weg', status: 'unknown' },
		{ type: 'lxc', vmid: 900, node: 'a', name: 'vorlage', status: 'stopped', template: 1 },
		{ type: 'storage', storage: 'nas', node: 'a', shared: 1, status: 'available', disk: 1, maxdisk: 4, plugintype: 'nfs', content: 'backup' },
		{ type: 'storage', storage: 'nas', node: 'b', shared: 1, status: 'unknown' },
		{ type: 'sdn', sdn: 'localnetwork' }
	],
	'/nodes/a/disks/lvmthin': [{ vg: 'pve', lv: 'data', lv_size: 100, used: 40, metadata_size: 10, metadata_used: 1 }],
	'/nodes/a/lxc/102/config': { onboot: 1, ostype: 'debian', env: 'PASSWORT=geheim', mp0: '/mnt/x,mp=/x', mp1: 'local-lvm:vm-1,mp=/y' }
};

beforeAll(async () => {
	execFileSync('sh', ['scripts/make-cert.sh', '127.0.0.1', dir]);
	ca = readFileSync(join(dir, 'ca.crt'), 'utf8');
	server = createServer(
		{ cert: readFileSync(join(dir, 'app.crt')), key: readFileSync(join(dir, 'app.key')) },
		(req, res) => {
			const entry: (typeof requests)[number] = { method: req.method, url: req.url, auth: req.headers.authorization, body: '' };
			requests.push(entry);
			req.on('data', (chunk) => (entry.body += String(chunk)));
			const path = (req.url ?? '').replace('/api2/json', '').split('?')[0]!;
			const answer = answers[path];
			if (answer === 'abbruch') {
				req.socket.destroy();
			} else if (typeof answer === 'number') {
				res.writeHead(answer).end();
			} else if (answer === undefined) {
				res.writeHead(501).end();
			} else {
				req.on('end', () => res.end(JSON.stringify({ data: answer })));
			}
		}
	);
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
	answers = { ...base };
});

const source = (change: Partial<ProxmoxConfig> = {}) =>
	createRealSource({ urls: [url], tokenId: 'app@pve!read', tokenSecret: SECRET, ca, ...change });

describe('Proxmox-Anbindung', () => {
	it('liest den Cluster und lässt Unbekanntes unbekannt', async () => {
		const result = await source().overview();
		expect(result).toMatchObject({ clusterName: 'zuhause', quorate: true, poolErrors: [] });
		expect(result.nodes.map((node) => [node.name, node.online])).toEqual([['a', true], ['b', false]]);
		expect(result.guests.map((g) => g.vmid)).toEqual([101, 102, 200, 201]);
		expect(result.guests[0]).toMatchObject({ disk: 3, tags: ['community-script', 'dns'], autostart: null });
		expect(result.guests[1]).toMatchObject({ status: 'stopped', autostart: true });
		expect(result.guests[2]?.disk).toBeNull();
		expect(result.guests[3]?.status).toBe('unknown');
		expect(result.pools).toMatchObject([{ node: 'a', used: 40 }]);
		expect(result.storages).toHaveLength(1);
		expect(result.storages[0]).toMatchObject({ node: null, available: true });
	});
	it('liest nur und schickt den Token nur im Header', async () => {
		await source().overview();
		expect(new Set(requests.map((r) => r.method))).toEqual(new Set(['GET']));
		expect(requests.every((r) => r.auth === `PVEAPIToken=app@pve!read=${SECRET}`)).toBe(true);
		expect(requests.some((r) => r.url?.includes(SECRET))).toBe(false);
	});
	it('gibt aus der Konfiguration nur bekannte Felder weiter', async () => {
		const config = await source().config({ vmid: 102, type: 'lxc', node: 'a' });
		expect(config).toEqual({ autostart: true, osType: 'debian', unprivileged: false, bindMounts: ['/mnt/x'] });
	});
	it('zeigt die Übersicht auch, wenn ein Pool nicht lesbar ist', async () => {
		answers['/nodes/a/disks/lvmthin'] = 500;
		const result = await source().overview();
		expect(result.poolErrors).toMatchObject([{ node: 'a' }]);
		expect(result.guests).toHaveLength(4);
	});
	it.each([[401, 'auth'], [403, 'forbidden'], [595, 'node'], [500, 'other']])(
		'ordnet Status %i als „%s“ ein',
		async (status, kind) => {
			answers['/cluster/resources'] = status;
			await expect(source().overview()).rejects.toMatchObject({ kind });
		}
	);
	it('lehnt ein unbekanntes Zertifikat ab, bevor der Token gesendet wird', async () => {
		await expect(source({ ca: undefined }).overview()).rejects.toMatchObject({ kind: 'certificate' });
		expect(requests).toEqual([]);
	});
	it('weicht auf den nächsten Host aus', async () => {
		const dead = new URL('https://127.0.0.1:1');
		expect((await source({ urls: [dead, url] }).overview()).clusterName).toBe('zuhause');
		const error = await source({ urls: [dead] }).overview().catch((e: unknown) => e);
		expect(error).toMatchObject({ kind: 'unreachable' });
		expect(String(error)).not.toContain(SECRET);
	});
	it('sendet Aktionen als POST und erlaubt nur die vier vorgesehenen', async () => {
		const guest = { vmid: 101, type: 'lxc', node: 'a', ha: false } as const;
		const upid = 'UPID:a:1:2:3:vzstop:101:app@pve!read:';
		for (const action of ['start', 'stop', 'shutdown', 'reboot'] as const) {
			answers[`/nodes/a/lxc/101/status/${action}`] = upid;
			expect(await source().power(guest, action)).toBe(upid);
			expect(requests.at(-1)).toMatchObject({
				method: 'POST',
				url: `/api2/json/nodes/a/lxc/101/status/${action}`,
				body: action === 'stop' ? 'overrule-shutdown=1' : ''
			});
		}
		await source().power({ ...guest, ha: true }, 'stop');
		expect(requests.at(-1)?.body).toBe('');

		requests = [];
		await expect(source().power(guest, 'suspend' as 'stop')).rejects.toThrow(/Nicht erlaubt/);
		await expect(source().power({ ...guest, node: '../../access' }, 'stop')).rejects.toThrow(/Nicht erlaubt/);
		expect(requests).toEqual([]);
	});
	it('schickt eine Aktion nach einem Abbruch nicht noch einmal', async () => {
		const guest = { vmid: 101, type: 'lxc', node: 'a', ha: false } as const;
		answers['/nodes/a/lxc/101/status/reboot'] = 'abbruch';
		await expect(source({ urls: [url, url] }).power(guest, 'reboot')).rejects.toMatchObject({ sent: true });
		expect(requests).toHaveLength(1);

		answers['/nodes/a/lxc/101/status/start'] = 'UPID:x';
		const dead = new URL('https://127.0.0.1:1');
		expect(await source({ urls: [dead, url] }).power(guest, 'start')).toBe('UPID:x');
	});
	it('liest Aufgaben und ihren Ausgang', async () => {
		answers['/cluster/tasks'] = [
			{ upid: 'A', node: 'a', type: 'vzdump', id: '', user: 'root@pam', starttime: 10, endtime: 20, status: 'WARNINGS: 2' },
			{ upid: 'B', node: 'a', type: 'vzstart', id: '101', user: 'root@pam', starttime: 30 },
			{ upid: 'C', node: 'a', type: 'vzstop', id: '101', user: 'root@pam', starttime: 5, endtime: 6, status: 'kaputt' }
		];
		expect((await source().tasks()).map((t) => [t.upid, t.vmid, t.state])).toEqual([
			['B', 101, 'running'], ['A', null, 'warnings'], ['C', 101, 'failed']
		]);
		answers['/nodes/a/tasks/B/status'] = { status: 'stopped', exitstatus: 'OK' };
		expect(await source().task('a', 'B')).toEqual({ state: 'ok', result: 'OK' });
	});
	it('übernimmt Lücken im Verlauf', async () => {
		answers['/nodes/a/lxc/101/rrddata'] = [{ time: 120, cpu: 0.5, mem: 7 }, { time: 60 }];
		expect(await source().history({ vmid: 101, type: 'lxc', node: 'a' }, 'hour')).toEqual([
			{ time: 60, cpu: null, mem: null },
			{ time: 120, cpu: 0.5, mem: 7 }
		]);
		expect(requests.at(-1)?.url).toContain('timeframe=hour');
	});
	it('blendet den Eintrag „current“ bei Snapshots aus', async () => {
		answers['/nodes/a/lxc/101/snapshot'] = [{ name: 'alt', snaptime: 1 }, { name: 'neu', snaptime: 2 }, { name: 'current' }];
		const names = (await source().snapshots({ vmid: 101, type: 'lxc', node: 'a' })).map((s) => s.name);
		expect(names).toEqual(['neu', 'alt']);
	});
});
