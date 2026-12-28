import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProxmoxConfig } from '../../src/lib/server/config.ts';
import { createRealSource } from '../../src/lib/server/proxmox/real.ts';

const SECRET = '12345678-1234-1234-1234-123456789abc';
const dir = mkdtempSync(join(tmpdir(), 'proxmoxmanager-'));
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
		expect(config).toEqual({ autostart: true, osType: 'debian', unprivileged: false, bindMounts: ['/mnt/x'], unsavedDisks: ['/y (mp1)'], noSnapshot: 'folder', nets: [] });
	});
	it('nennt Platten, die nicht im Backup sind', async () => {
		answers['/nodes/a/lxc/103/config'] = {
			rootfs: 'lvm:vm-103-disk-0,size=8G', mp0: 'lvm:vm-103-disk-1,mp=/data,size=9G', mp1: 'lvm:vm-103-disk-2,mp=/db,backup=1',
			mp2: 'lvm:vm-103-disk-3,mp=/tmp,backup=0', mp3: '/mnt/x,mp=/x'
		};
		expect((await source().config({ vmid: 103, type: 'lxc', node: 'a' })).unsavedDisks).toEqual(['/data (mp0)', '/tmp (mp2)']);
		answers['/nodes/a/qemu/200/config'] = { scsi0: 'lvm:vm-200-disk-0,size=8G', scsi1: 'lvm:vm-200-disk-1,backup=0', ide2: 'local:iso/a.iso,media=cdrom,backup=0', scsihw: 'virtio-scsi-pci' };
		expect((await source().config({ vmid: 200, type: 'qemu', node: 'a' })).unsavedDisks).toEqual(['scsi1']);
	});
	it('fragt Proxmox, ob ein Snapshot möglich ist', async () => {
		const guest = { vmid: 103, type: 'lxc', node: 'a' } as const;
		answers['/nodes/a/lxc/103/config'] = { rootfs: 'nas:103/vm-103-disk-0.raw,size=8G' };
		const reason = async (answer: unknown) => {
			answers['/nodes/a/lxc/103/feature'] = answer;
			return (await source().config(guest)).noSnapshot;
		};
		expect(await reason({ hasFeature: 0 })).toBe('storage');
		expect(requests.at(-1)?.url).toContain('feature=snapshot');
		expect(await reason({ hasFeature: 1 })).toBeNull();
		// Not known is not a no.
		expect(await reason({})).toBeNull();
		expect(await reason(500)).toBeNull();
	});
	it('bietet Snapshots nach einem Umbau der Platten von selbst wieder an', async () => {
		const guest = { vmid: 103, type: 'lxc', node: 'a' } as const;
		answers['/nodes/a/lxc/103/config'] = { rootfs: 'nas:103/vm-103-disk-0.raw,size=8G' };
		answers['/nodes/a/lxc/103/feature'] = { hasFeature: 0 };
		const proxmox = source();
		expect((await proxmox.config(guest)).noSnapshot).toBe('storage');
		answers['/nodes/a/lxc/103/feature'] = { hasFeature: 1 };
		const later = Date.now() + 61_000;
		const clock = vi.spyOn(Date, 'now').mockReturnValue(later);
		expect((await proxmox.config(guest)).noSnapshot).toBeNull();
		clock.mockRestore();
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
		// Its own token: a late request of the test before may still arrive here.
		await expect(source({ ca: undefined, tokenId: 'fremd@pve!x' }).overview()).rejects.toMatchObject({ kind: 'certificate' });
		expect(requests.filter((r) => r.auth?.includes('fremd@pve!x'))).toEqual([]);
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
	it('liest für die Backups alle Aufgaben eines Hosts und das ganze Protokoll', async () => {
		answers['/nodes/a/tasks'] = [{ upid: 'A', node: 'a', type: 'vzdump', id: '', user: 'root@pam', starttime: 10, endtime: 20, status: 'OK' }];
		answers['/nodes/a/tasks/A/log'] = [{ n: 1, t: 'TASK OK' }];
		expect(await source().nodeTasks('a', 5)).toMatchObject([{ upid: 'A', state: 'ok' }]);
		expect(requests.at(-1)?.url).toContain('since=5');
		expect(await source().taskLog('a', 'A', true)).toEqual(['TASK OK']);
		expect(requests.at(-1)?.url).toContain('limit=0');
	});
	it('liest den Verlauf eines Speichers und ordnet Thin-Pools zu', async () => {
		answers['/nodes/a/storage/nas/rrddata'] = [{ time: 120, used: 7, total: 9 }, { time: 60 }];
		expect(await source().storageHistory('a', 'nas')).toEqual([{ time: 120, used: 7 }]);
		expect(requests.at(-1)?.url).toContain('timeframe=month');
		answers['/storage'] = [
			{ storage: 'local-lvm', type: 'lvmthin', vgname: 'pve', thinpool: 'data', nodes: 'a,b' },
			{ storage: 'nas', type: 'nfs' }
		];
		expect(await source().poolStorages()).toEqual([{ storage: 'local-lvm', vg: 'pve', pool: 'data', nodes: ['a', 'b'] }]);
	});
	it('liest, was der API-Schlüssel darf', async () => {
		answers['/access/permissions'] = { '/': { 'VM.Audit': 1, 'Sys.Audit': 1 }, '/vms': { 'VM.Audit': 1, 'VM.PowerMgmt': 0 } };
		expect(await source().privileges()).toEqual(['Sys.Audit', 'VM.Audit', 'VM.PowerMgmt']);
		answers['/access/permissions'] = {};
		expect(await source().privileges()).toEqual([]);
	});
	it('übernimmt Lücken im Verlauf', async () => {
		answers['/nodes/a/lxc/101/rrddata'] = [{ time: 120, cpu: 0.5, mem: 7, netin: 10, netout: 20 }, { time: 60 }];
		expect(await source().history({ vmid: 101, type: 'lxc', node: 'a' }, 'hour')).toEqual([
			{ time: 60, cpu: null, mem: null, netIn: null, netOut: null },
			{ time: 120, cpu: 0.5, mem: 7, netIn: 10, netOut: 20 }
		]);
		expect(requests.at(-1)?.url).toContain('timeframe=hour');
	});
	it('liest die Schnittstellen von Containern und VMs', async () => {
		const guest = { vmid: 101, type: 'lxc', node: 'a' } as const;
		answers['/nodes/a/lxc/101/config'] = {
			net0: 'name=eth0,bridge=vmbr0,firewall=1,gw=192.168.1.1,hwaddr=bc:24:11:aa:bb:cc,ip=192.168.1.20/24,tag=30,type=veth',
			net1: 'name=eth1,bridge=vmbr1,hwaddr=BC:24:11:AA:BB:CD,ip=dhcp,link_down=1,rate=12.5'
		};
		expect((await source().config(guest)).nets).toEqual([
			{ name: 'eth0', mac: 'BC:24:11:AA:BB:CC', bridge: 'vmbr0', vlan: 30, firewall: true, ip: '192.168.1.20/24', ip6: null, gateway: '192.168.1.1', rate: null, connected: true },
			{ name: 'eth1', mac: 'BC:24:11:AA:BB:CD', bridge: 'vmbr1', vlan: null, firewall: false, ip: 'dhcp', ip6: null, gateway: null, rate: 12.5, connected: false }
		]);
		answers['/nodes/a/qemu/200/config'] = { net0: 'virtio=BC:24:11:00:00:01,bridge=vmbr0' };
		expect((await source().config({ vmid: 200, type: 'qemu', node: 'a' })).nets).toMatchObject([
			{ name: 'net0', mac: 'BC:24:11:00:00:01', bridge: 'vmbr0', ip: null, firewall: false }
		]);
		answers['/nodes/a/lxc/101/interfaces'] = [
			{ name: 'lo', inet: '127.0.0.1/8' },
			{ name: 'eth0', hwaddr: 'bc:24:11:aa:bb:cc', inet: '192.168.1.20/24', inet6: 'fe80::1/64' }
		];
		expect(await source().interfaces(guest)).toEqual([
			{ name: 'eth0', mac: 'BC:24:11:AA:BB:CC', addresses: ['192.168.1.20/24', 'fe80::1/64'] }
		]);
	});
	it('liest Werte, Netz und Verlauf eines Hosts', async () => {
		answers['/nodes/a/status'] = {
			cpuinfo: { model: 'N305', cores: 8, cpus: 8, sockets: 1 }, loadavg: ['0.61', '0.70', '0.66'],
			swap: { used: 0, total: 4 }, rootfs: { used: 3, total: 9 }, pveversion: 'pve-manager/9.1.4/abc',
			'current-kernel': { release: '6.17.4-1-pve' }
		};
		expect(await source().node('a')).toEqual({
			cpuModel: 'N305', sockets: 1, cores: 8, threads: 8, load: [0.61, 0.7, 0.66], swap: 0, maxSwap: 4,
			root: 3, maxRoot: 9, version: '9.1.4', kernel: '6.17.4-1-pve'
		});
		answers['/nodes/a/status'] = {};
		expect(await source().node('a')).toMatchObject({ cpuModel: null, load: [], root: null, version: null });
		answers['/nodes/a/network'] = [
			{ iface: 'vmbr0', type: 'bridge', active: 1, cidr: '192.168.1.11/24', gateway: '192.168.1.1', bridge_ports: 'enp1s0', bridge_vlan_aware: 1, comments: 'Heimnetz\n' },
			{ iface: 'enp1s0', type: 'eth' }
		];
		expect(await source().nodeNetwork('a')).toEqual([
			{ name: 'enp1s0', type: 'eth', active: false, addresses: [], gateway: null, ports: [], vlanAware: false, comment: null },
			{ name: 'vmbr0', type: 'bridge', active: true, addresses: ['192.168.1.11/24'], gateway: '192.168.1.1', ports: ['enp1s0'], vlanAware: true, comment: 'Heimnetz' }
		]);
		answers['/nodes/a/rrddata'] = [{ time: 60, cpu: 0.1, memused: 5, netin: 1, netout: 2 }];
		expect(await source().nodeHistory('a', 'day')).toEqual([{ time: 60, cpu: 0.1, mem: 5, netIn: 1, netOut: 2 }]);
		expect(new Set(requests.map((r) => r.method))).toEqual(new Set(['GET']));
	});
	it('liest, wohin die Backup-Aufträge schreiben', async () => {
		answers['/cluster/backup'] = [
			{ id: 'a', storage: 'nas', all: 1, exclude: '102,103', enabled: 1 },
			{ id: 'b', storage: 'usb', vmid: '101, 104', node: 'a' },
			{ id: 'c', storage: 'alt', all: 1, enabled: 0 },
			{ id: 'd', dumpdir: '/tmp', all: 1 }
		];
		expect(await source().backupJobs()).toEqual([
			{ storage: 'nas', node: null, all: true, vmids: [], exclude: [102, 103] },
			{ storage: 'usb', node: 'a', all: false, vmids: [101, 104], exclude: [] }
		]);
	});
	it('blendet den Eintrag „current“ bei Snapshots aus', async () => {
		answers['/nodes/a/lxc/101/snapshot'] = [{ name: 'alt', snaptime: 1 }, { name: 'neu', snaptime: 2 }, { name: 'current' }];
		const names = (await source().snapshots({ vmid: 101, type: 'lxc', node: 'a' })).map((s) => s.name);
		expect(names).toEqual(['neu', 'alt']);
	});
});
