import type {
	ClusterNode,
	Guest,
	GuestType,
	HistoryPoint,
	HistoryRange,
	NodeDetails,
	NodeInterface,
	Overview,
	PowerAction,
	Task,
	ThinPool
} from '../../types.ts';
import { HELPER_NOTE } from '../../backups.ts';
import { ProxmoxError, type ProxmoxSource } from './source.ts';

export const demoScenarios = ['problems', 'healthy', 'node-offline', 'unreachable', 'no-helper', 'old-helper', 'wrong-token'] as const;

export type DemoScenario = (typeof demoScenarios)[number];

export const isDemoScenario = (value: unknown): value is DemoScenario =>
	demoScenarios.some((scenario) => scenario === value);

const GB = 1024 ** 3;
const DAY = 86_400;

interface DemoGuest {
	vmid: number;
	type: GuestType;
	name: string;
	node: string;
	cores: number;
	memGb: number;
	memUse: number;
	diskGb: number;
	diskUse: number;
	cpu: number;
	days: number;
	off?: boolean;
	bindMounts?: string[];
	unsavedDisks?: string[];
	/** Its disk is on a storage that cannot do snapshots */
	noSnapshot?: boolean;
	snapshot?: string;
	noBackupJob?: boolean;
	community?: boolean;
}

const guests: DemoGuest[] = [
	{ vmid: 100, type: 'lxc', name: 'proxmoxmanager', node: 'pve-1', cores: 1, memGb: 1, memUse: 0.24, diskGb: 8, diskUse: 0.18, cpu: 0.02, days: 6 },
	{ vmid: 101, type: 'lxc', name: 'adguard', node: 'pve-1', cores: 1, memGb: 0.5, memUse: 0.31, diskGb: 4, diskUse: 0.42, cpu: 0.02, days: 41, community: true },
	{ vmid: 102, type: 'lxc', name: 'nginxproxymanager', node: 'pve-1', cores: 2, memGb: 1, memUse: 0.44, diskGb: 8, diskUse: 0.37, cpu: 0.03, days: 41, community: true },
	{ vmid: 103, type: 'lxc', name: 'vaultwarden', node: 'pve-1', cores: 1, memGb: 0.5, memUse: 0.27, diskGb: 6, diskUse: 0.22, cpu: 0.01, days: 12, community: true, snapshot: 'debian-12' },
	{ vmid: 104, type: 'lxc', name: 'jellyfin', node: 'pve-1', cores: 4, memGb: 4, memUse: 0.52, diskGb: 24, diskUse: 0.58, cpu: 0.18, days: 6, community: true, bindMounts: ['/mnt/medien'] },
	{ vmid: 105, type: 'lxc', name: 'grafana', node: 'pve-1', cores: 1, memGb: 1, memUse: 0.35, diskGb: 6, diskUse: 0.41, cpu: 0.04, days: 41, community: true },
	{ vmid: 201, type: 'lxc', name: 'paperless-ngx', node: 'pve-2', cores: 2, memGb: 3, memUse: 0.48, diskGb: 16, diskUse: 0.55, cpu: 0.05, days: 9, community: true, snapshot: 'debian-12' },
	{ vmid: 202, type: 'lxc', name: 'immich', node: 'pve-2', cores: 4, memGb: 6, memUse: 0.63, diskGb: 60, diskUse: 0.61, cpu: 0.22, days: 9, community: true, bindMounts: ['/mnt/fotos'] },
	{ vmid: 203, type: 'lxc', name: 'mealie', node: 'pve-2', cores: 1, memGb: 1, memUse: 0.38, diskGb: 8, diskUse: 0.29, cpu: 0.01, days: 23, community: true },
	{ vmid: 204, type: 'qemu', name: 'windows-11', node: 'pve-2', cores: 6, memGb: 16, memUse: 0.4, diskGb: 120, diskUse: 0, cpu: 0.1, days: 0, off: true, noBackupJob: true },
	{ vmid: 205, type: 'lxc', name: 'uptimekuma', node: 'pve-2', cores: 1, memGb: 1, memUse: 0.22, diskGb: 4, diskUse: 0.48, cpu: 0.03, days: 23, community: true },
	{ vmid: 301, type: 'qemu', name: 'openmediavault', node: 'pve-3', cores: 2, memGb: 4, memUse: 0.57, diskGb: 32, diskUse: 0, cpu: 0.06, days: 88 },
	{ vmid: 302, type: 'lxc', name: 'forgejo', node: 'pve-3', cores: 2, memGb: 2, memUse: 0.33, diskGb: 20, diskUse: 0.34, cpu: 0.02, days: 30, community: true },
	{ vmid: 303, type: 'lxc', name: 'postgresql', node: 'pve-3', cores: 2, memGb: 4, memUse: 0.66, diskGb: 20, diskUse: 0.47, cpu: 0.07, days: 30, community: true },
	{ vmid: 304, type: 'lxc', name: 'freshrss', node: 'pve-3', cores: 1, memGb: 0.5, memUse: 0.41, diskGb: 4, diskUse: 0.36, cpu: 0.01, days: 30, community: true, noSnapshot: true, unsavedDisks: ['/opt/freshrss/data (mp0)'] },
	{ vmid: 305, type: 'lxc', name: 'testcontainer', node: 'pve-3', cores: 1, memGb: 0.5, memUse: 0.2, diskGb: 4, diskUse: 0.2, cpu: 0, days: 0, off: true, noBackupJob: true }
];

/** Smooth, repeatable movement between -1 and 1, so that values look alive but do not jump. */
const wave = (seed: number, time: number, period: number) =>
	0.6 * Math.sin((2 * Math.PI * time) / period + seed) +
	0.4 * Math.sin((2 * Math.PI * time) / (period / 3.7) + seed * 2.3);

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** How long an action takes in the demo, in seconds */
const DURATION: Record<PowerAction, number> = { start: 2, shutdown: 3, reboot: 5, stop: 1 };
/** Two guests that show what a failure looks like */
const HANGS = 301;
const BROKEN = 305;
const BACKUP = 302;
/** Among the problems: a backup that failed twice, and a guest that fell out of the backup job */
const UNSAVED = 202;
const FORGOTTEN = 205;

interface DemoTask extends Omit<Task, 'state' | 'result' | 'endedAt'> {
	endsAt: number;
	finalResult: string;
	log: string[];
	effect?: () => void;
}

const hosts: Record<string, NodeDetails & { ip: string; ports: string[]; cpu: number; mem: number; net: number }> = {
	'pve-1': { ip: '192.168.1.11', ports: ['enp1s0'], cpu: 0.14, mem: 14.2, net: 2.4e6, cpuModel: 'Intel(R) Core(TM) i5-12500T', sockets: 1, cores: 6, threads: 12, load: [1.12, 0.98, 1.04], swap: 0.1 * GB, maxSwap: 8 * GB, root: 18 * GB, maxRoot: 94 * GB, version: '9.1.4', kernel: '6.17.4-1-pve' },
	'pve-2': { ip: '192.168.1.12', ports: ['enp2s0', 'enp3s0'], cpu: 0.21, mem: 27.9, net: 6.1e6, cpuModel: 'AMD Ryzen 7 5700G', sockets: 1, cores: 8, threads: 16, load: [2.31, 2.05, 1.88], swap: 0, maxSwap: 8 * GB, root: 27 * GB, maxRoot: 94 * GB, version: '9.1.4', kernel: '6.17.4-1-pve' },
	'pve-3': { ip: '192.168.1.13', ports: ['enp1s0'], cpu: 0.09, mem: 11.4, net: 1.1e6, cpuModel: 'Intel(R) N305', sockets: 1, cores: 8, threads: 8, load: [0.61, 0.7, 0.66], swap: 0, maxSwap: 4 * GB, root: 36 * GB, maxRoot: 94 * GB, version: '9.1.2', kernel: '6.17.2-1-pve' }
};
const demoMac = (vmid: number) =>
	`BC:24:11:${[vmid >> 8, vmid & 255, (vmid * 37) & 255].map((n) => n.toString(16).padStart(2, '0')).join(':')}`.toUpperCase();
/** These are on their own network for devices that should stay apart. */
const VLAN: Record<number, number> = { 204: 30, 305: 30 };

/** What the demo of the update helper needs to change here */
export interface DemoHost extends ProxmoxSource {
	reset(): void;
	addSnapshot(vmid: number, name: string, at?: number): void;
	removeSnapshot(vmid: number, name: string): void;
	poolShare(node: string): number;
	isRunning(vmid: number): boolean;
	backupFiles(node: string): { vmid: number; at: number }[];
}

export function createDemoSource(getScenario: () => DemoScenario, speed = 1): DemoHost {
	const extraSnapshots = new Map<number, { name: string; at: number }[]>();
	/** Among the problems: Grafana has the address of Vaultwarden. */
	const hostPart = (vmid: number) => (vmid === 105 && getScenario() === 'problems' ? 103 : vmid % 250);
	const poolUse = (node: string) =>
		({ 'pve-1': 0.46, 'pve-2': getScenario() === 'problems' ? 0.88 : 0.71 })[node] ?? 0.39;
	const start = Math.floor(Date.now() / 1000);
	/** Guests switched on or off by the user, with the time of the change */
	const changed = new Map<number, { running: boolean; at: number }>();
	let ownTasks: DemoTask[] = [];
	let counter = 0;

	const upid = (node: string, type: string, id: string, startedAt: number) => {
		const hex = (value: number) => value.toString(16).toUpperCase().padStart(8, '0');
		return `UPID:${node}:${hex(4096 + counter++)}:${hex(startedAt % 1e6)}:${hex(startedAt)}:${type}:${id}:root@pam:`;
	};
	const past = (hours: number, seconds: number, node: string, type: string, id = '', finalResult = 'OK', log: string[] = []): DemoTask => {
		const startedAt = start - hours * 3600;
		return {
			upid: upid(node, type, id, startedAt), node, type, vmid: id ? Number(id) : null, user: 'root@pam',
			startedAt, endsAt: startedAt + seconds, finalResult,
			log: [...log, finalResult === 'OK' ? 'TASK OK' : finalResult.startsWith('WARN') ? `TASK ${finalResult}` : `TASK ERROR: ${finalResult}`]
		};
	};
	const history: DemoTask[] = [
		{ ...past(0, 0, 'pve-3', 'vzdump', String(BACKUP)), startedAt: start - 140, endsAt: Infinity, log: ['INFO: starting new backup job: vzdump 302', 'INFO: Starting Backup of VM 302 (lxc)', 'INFO: creating vzdump archive'] },
		past(5, 95, 'pve-1', 'aptupdate'),
		past(27, 4, 'pve-3', 'vzstart', String(BROKEN), `startup for container '${BROKEN}' failed`, ['run_buffer: 571 Script exited with status 2', 'lxc_init: 845 Failed to run lxc.hook.pre-start']),
		past(76, 1, 'pve-1', 'vzsnapshot', '104', 'snapshot feature is not available'),
		past(147, 6, 'pve-1', 'vzreboot', '104')
	];

	/** At two in the morning. A job that ran past midnight would be spread over two days. */
	const lastNight = new Date((start - 4 * 3600) * 1000).setHours(2, 0, 0, 0) / 1000;
	/** The backup job of one night on one host, with a log like the one of vzdump. */
	function nightly(node: string, night: number, scenario: DemoScenario): DemoTask {
		const startedAt = lastNight - night * 24 * 3600;
		const problems = scenario === 'problems';
		const lines = ['INFO: starting new backup job: vzdump --all 1 --storage backup-nas --mode snapshot'];
		let at = startedAt;
		let failed = false;
		const stamp = () => new Date(at * 1000).toISOString().slice(0, 19).replace('T', ' ');
		for (const guest of guests) {
			if (guest.node !== node || guest.noBackupJob) continue;
			if (problems && guest.vmid === FORGOTTEN && night < 11) continue;
			lines.push(`INFO: Starting Backup of VM ${guest.vmid} (${guest.type})`, `INFO: Backup started at ${stamp()}`);
			at += 60 + guest.diskGb * 12;
			if (problems && guest.vmid === UNSAVED && night < 2) {
				failed = true;
				lines.push(`ERROR: Backup of VM ${guest.vmid} failed - CT is locked (snapshot-delete)`, `INFO: Failed at ${stamp()}`);
				continue;
			}
			if (guest.bindMounts) lines.push(`INFO: excluding bind mount point mp0 ('${guest.bindMounts[0]}') from backup (not a volume)`);
			lines.push(
				`INFO: creating vzdump archive '/mnt/pve/backup-nas/dump/vzdump-${guest.type}-${guest.vmid}.zst'`,
				`INFO: Finished Backup of VM ${guest.vmid} (00:0${1 + (guest.vmid % 8)}:12)`,
				`INFO: Backup finished at ${stamp()}`
			);
		}
		lines.push(failed ? 'INFO: Backup job finished with errors' : 'INFO: Backup job finished successfully');
		lines.push(failed ? 'TASK ERROR: job errors' : 'TASK OK');
		const hex = startedAt.toString(16).toUpperCase().padStart(8, '0');
		return {
			upid: `UPID:${node}:0000B000:00000000:${hex}:vzdump::root@pam:`, node, type: 'vzdump', vmid: null, user: 'root@pam',
			startedAt, endsAt: at + 2, finalResult: failed ? 'job errors' : 'OK', log: lines
		};
	}
	const NIGHTS = 20;
	const nights = (node: string) => Array.from({ length: NIGHTS }, (_, night) => nightly(node, night, getScenario()));

	/** Applies everything that has finished by now. */
	function settle() {
		const now = Date.now() / 1000;
		for (const task of ownTasks) {
			if (task.effect && task.endsAt <= now) {
				task.effect();
				delete task.effect;
			}
		}
	}
	const toTask = ({ upid, node, type, vmid, user, startedAt, endsAt, finalResult }: DemoTask): Task => {
		const task = { upid, node, type, vmid, user, startedAt };
		if (endsAt > Date.now() / 1000) return { ...task, endedAt: null, state: 'running', result: null };
		const state = finalResult === 'OK' ? 'ok' : finalResult.startsWith('WARNINGS') ? 'warnings' : 'failed';
		return { ...task, endedAt: Math.floor(endsAt), state, result: finalResult };
	};
	const allTasks = () => [...ownTasks, ...history, ...Object.keys(hosts).flatMap(nights)];

	function check(node?: string) {
		const scenario = getScenario();
		if (scenario === 'unreachable') {
			throw new ProxmoxError('unreachable', '192.168.1.11:8006 /cluster/resources: EHOSTUNREACH');
		}
		if (scenario === 'node-offline' && node === 'pve-3') {
			throw new ProxmoxError('node', '192.168.1.11:8006 /nodes/pve-3: 595 No route to host');
		}
		return scenario;
	}

	function find(vmid: number): DemoGuest {
		const guest = guests.find((entry) => entry.vmid === vmid);
		if (!guest) throw new ProxmoxError('other', `No guest ${vmid}`);
		return guest;
	}

	function toGuest(entry: DemoGuest, scenario: DemoScenario, now: number): Guest {
		const offline = scenario === 'node-offline' && entry.node === 'pve-3';
		const crashed = scenario === 'problems' && entry.name === 'paperless-ngx';
		const change = changed.get(entry.vmid);
		const isOn = change?.running ?? !(entry.off || crashed);
		const status = offline ? 'unknown' : isOn ? 'running' : 'stopped';
		const running = status === 'running';
		const move = wave(entry.vmid, now, 600);
		return {
			vmid: entry.vmid,
			type: entry.type,
			name: entry.name,
			node: entry.node,
			status,
			cpu: running ? clamp(entry.cpu * (1 + 0.5 * move), 0, 1) : null,
			cores: entry.cores,
			mem: running ? entry.memGb * GB * clamp(entry.memUse + 0.02 * move, 0, 1) : null,
			maxMem: entry.memGb * GB,
			disk: running && entry.type === 'lxc' ? entry.diskGb * GB * entry.diskUse : null,
			maxDisk: entry.diskGb * GB,
			uptime: running ? (change ? now - change.at : entry.days * DAY + 11_520 + (now - start)) : null,
			tags: entry.community ? ['community-script'] : [],
			lock: entry.vmid === BACKUP && !offline ? 'backup' : null,
			autostart: status === 'stopped' ? !entry.off : null,
			ha: false
		};
	}

	async function overview(): Promise<Overview> {
		const scenario = check();
		settle();
		const now = Math.floor(Date.now() / 1000);
		const offline = (node: string) => scenario === 'node-offline' && node === 'pve-3';
		const nodes: ClusterNode[] = [
			{ name: 'pve-1', cores: 12, maxMem: 32 * GB, cpu: 0.14, mem: 14.2 * GB, uptime: 41 * DAY },
			{ name: 'pve-2', cores: 16, maxMem: 64 * GB, cpu: 0.21, mem: 27.9 * GB, uptime: 41 * DAY },
			{ name: 'pve-3', cores: 8, maxMem: 32 * GB, cpu: 0.09, mem: 11.4 * GB, uptime: 88 * DAY }
		].map((node) =>
			offline(node.name)
				? { ...node, online: false, cpu: null, mem: null, uptime: null }
				: { ...node, online: true }
		);
		const pool = (node: string, size: number, used: number, meta: number): ThinPool => ({
			node,
			vg: 'pve',
			name: 'data',
			size: size * GB,
			used: size * GB * used,
			metaSize: 4 * GB,
			metaUsed: 4 * GB * meta
		});
		return {
			clusterName: 'zuhause',
			quorate: true,
			nodes,
			guests: guests.map((entry) => toGuest(entry, scenario, now)),
			pools: [
				pool('pve-1', 794, poolUse('pve-1'), 0.12),
				pool('pve-2', 1670, poolUse('pve-2'), 0.24),
				pool('pve-3', 348, poolUse('pve-3'), 0.09)
			].filter((entry) => !offline(entry.node)),
			poolErrors: [],
			storages: [
				{ name: 'backup-nas', node: null, type: 'nfs', content: ['backup'], used: 2210 * GB, size: 3700 * GB, available: true, via: 'pve-1' },
				...nodes.map((node, i) => ({
					name: 'local',
					node: node.name,
					type: 'dir',
					content: ['iso', 'vztmpl'],
					used: node.online ? (18 + i * 9) * GB : null,
					size: node.online ? 94 * GB : null,
					available: node.online,
					via: node.online ? node.name : null
				}))
			]
		};
	}

	const steps: Record<HistoryRange, [step: number, count: number]> = {
		hour: [60, 60],
		day: [900, 96],
		week: [3600, 168]
	};

	return {
		overview,
		reset() {
			changed.clear();
			extraSnapshots.clear();
			ownTasks = [];
		},
		addSnapshot(vmid, name, at = Math.floor(Date.now() / 1000)) {
			extraSnapshots.set(vmid, [{ name, at }, ...(extraSnapshots.get(vmid) ?? [])]);
		},
		removeSnapshot(vmid, name) {
			extraSnapshots.set(vmid, (extraSnapshots.get(vmid) ?? []).filter((entry) => entry.name !== name));
		},
		poolShare: poolUse,
		// All of them see the same storage, so every host lists its own backups only.
		backupFiles: (node) =>
			nights(node).flatMap(({ startedAt, log }) =>
				log.flatMap((line) => {
					const vmid = /^INFO: Finished Backup of VM (\d+) /.exec(line)?.[1];
					return vmid ? [{ vmid: Number(vmid), at: startedAt + 1 }] : [];
				})
			),
		isRunning: (vmid) => toGuest(find(vmid), getScenario(), start).status === 'running',
		async status({ vmid, node }) {
			const scenario = check(node);
			settle();
			return toGuest(find(vmid), scenario, Math.floor(Date.now() / 1000));
		},
		async tasks() {
			check();
			settle();
			return allTasks()
				.filter((task) => getScenario() !== 'node-offline' || task.node !== 'pve-3' || task.endsAt !== Infinity)
				.map(toTask)
				.sort((a, b) => b.startedAt - a.startedAt)
				.slice(0, 25);
		},
		async nodeTasks(node, since) {
			check(node);
			settle();
			return allTasks()
				.filter((task) => task.node === node && task.startedAt >= since)
				.map(toTask)
				.sort((a, b) => b.startedAt - a.startedAt);
		},
		async privileges() {
			check();
			return ['Datastore.Audit', 'Sys.Audit', 'VM.Audit', 'VM.PowerMgmt'];
		},
		async poolStorages() {
			check();
			return [{ storage: 'local-lvm', vg: 'pve', pool: 'data', nodes: null }];
		},
		async storageHistory(node, storage) {
			check(node);
			const now = Math.floor(Date.now() / 1000);
			const [size, share, perDay] =
				storage === 'backup-nas'
					? [3700, 2210 / 3700, 0.0021]
					: storage === 'local-lvm'
						? node === 'pve-2'
							? [1670, poolUse(node), getScenario() === 'problems' ? 0.0029 : 0.001]
							: [node === 'pve-1' ? 794 : 348, poolUse(node), 0.0001]
						: [94, 0.2, 0];
			return Array.from({ length: 360 }, (_, i) => {
				const time = now - (359 - i) * 7200;
				const days = (now - time) / DAY;
				return { time, used: size * GB * (share - days * perDay + 0.002 * wave(size, time, 3 * DAY)) };
			});
		},
		async task(node, id) {
			check(node);
			settle();
			const task = allTasks().find((entry) => entry.upid === id);
			if (!task) throw new ProxmoxError('other', '500 no such task');
			return toTask(task);
		},
		async taskLog(node, id) {
			check(node);
			return allTasks().find((entry) => entry.upid === id)?.log ?? [];
		},
		async power(guest, action) {
			check(guest.node);
			settle();
			const { vmid, node, type } = guest;
			const now = Date.now() / 1000;
			const kind = `${type === 'lxc' ? 'vz' : 'qm'}${action}`;
			const hangs = vmid === HANGS && (action === 'shutdown' || action === 'reboot');
			const error =
				vmid === BACKUP
					? 'CT is locked (backup)'
					: hangs
						? 'VM quit/powerdown failed - got timeout'
						: vmid === BROKEN && action === 'start'
							? `startup for container '${vmid}' failed`
							: null;
			// Like overrule-shutdown: the hard stop ends a shutdown that is still running.
			if (action === 'stop') {
				for (const task of ownTasks) {
					if (task.vmid === vmid && task.endsAt > now) {
						Object.assign(task, { endsAt: now, finalResult: 'unexpected status' });
						delete task.effect;
					}
				}
			}
			const seconds = (hangs ? 6 : DURATION[action]) / speed;
			const task: DemoTask = {
				upid: upid(node, kind, String(vmid), Math.floor(now)),
				node,
				type: kind,
				vmid,
				user: 'proxmoxmanager@pve!app',
				startedAt: Math.floor(now),
				endsAt: now + (vmid === BACKUP ? 0.5 / speed : seconds),
				finalResult: error ?? 'OK',
				log: [error ? `TASK ERROR: ${error}` : 'TASK OK']
			};
			if (!error) {
				const running = action === 'start' || action === 'reboot';
				task.effect = () => changed.set(vmid, { running, at: Math.floor(task.endsAt) });
			}
			ownTasks = [task, ...ownTasks].slice(0, 20);
			return task.upid;
		},
		async config({ vmid, node }) {
			check(node);
			const guest = find(vmid);
			return {
				autostart: !guest.off,
				osType: guest.type === 'lxc' ? 'debian' : guest.name.startsWith('windows') ? 'win11' : 'l26',
				unprivileged: guest.type === 'lxc' ? true : null,
				bindMounts: guest.bindMounts ?? [],
				unsavedDisks: guest.unsavedDisks ?? [],
				noSnapshot: guest.bindMounts ? 'folder' : guest.noSnapshot ? 'storage' : null,
				nets: [
					{
						name: guest.type === 'lxc' ? 'eth0' : 'net0',
						mac: demoMac(vmid),
						bridge: 'vmbr0',
						vlan: VLAN[vmid] ?? null,
						firewall: vmid !== 104,
						ip: guest.type === 'qemu' ? null : vmid < 200 ? `192.168.1.${hostPart(vmid)}/24` : 'dhcp',
						ip6: null,
						gateway: guest.type === 'lxc' && vmid < 200 ? '192.168.1.1' : null,
						rate: null,
						connected: true
					}
				]
			};
		},
		async snapshots({ vmid, node }) {
			check(node);
			const { snapshot } = find(vmid);
			return [
				...(extraSnapshots.get(vmid) ?? []).map(({ name, at }) => ({
					name,
					createdAt: at,
					description: HELPER_NOTE
				})),
				...(snapshot
					? [{ name: snapshot, createdAt: start - 17 * DAY, description: 'Debian 12' }]
					: [])
			];
		},
		async interfaces({ vmid, node, type }) {
			check(node);
			if (type !== 'lxc') return [];
			return [
				{
					name: 'eth0',
					mac: demoMac(vmid),
					addresses: [`192.168.${VLAN[vmid] ?? 1}.${hostPart(vmid)}/24`, 'fe80::be24:11ff:fe00:' + vmid + '/64']
				}
			];
		},
		async node(name) {
			check(name);
			const host = hosts[name];
			if (!host) throw new ProxmoxError('other', `500 hostname lookup '${name}' failed`);
			return host;
		},
		async nodeNetwork(name): Promise<NodeInterface[]> {
			check(name);
			const { ip, ports } = hosts[name]!;
			const base = { active: true, addresses: [], gateway: null, ports: [], vlanAware: false, comment: null };
			const bonded = ports.length > 1;
			return [
				...(bonded ? [{ ...base, name: 'bond0', type: 'bond', ports }] : []),
				...ports.map((port) => ({ ...base, name: port, type: 'eth' })),
				{ ...base, name: 'vmbr0', type: 'bridge', addresses: [`${ip}/24`], gateway: '192.168.1.1', ports: bonded ? ['bond0'] : ports, vlanAware: true, comment: 'LAN' },
				...(name === 'pve-1' ? [{ ...base, name: 'wlp2s0', type: 'eth', active: false }] : [])
			];
		},
		async nodeHistory(name, range) {
			check(name);
			const { cpu, mem, net, cores } = hosts[name]!;
			const [step, count] = steps[range];
			const end = Math.floor(Date.now() / 1000 / step) * step;
			const seed = cores! + net / 1e6;
			return Array.from({ length: count }, (_, i): HistoryPoint => {
				const time = end - (count - 1 - i) * step;
				return {
					time,
					cpu: clamp(cpu * (1.1 + 0.6 * wave(seed, time, 40 * step)), 0.01, 1),
					mem: mem * GB * (1 + 0.04 * wave(seed + 1, time, 70 * step)),
					netIn: net * Math.exp(1.2 * wave(seed + 2, time, 30 * step)),
					netOut: 0.6 * net * Math.exp(1.4 * wave(seed + 3, time, 25 * step))
				};
			});
		},
		async history({ vmid, node }, range) {
			const scenario = check(node);
			const guest = find(vmid);
			const [step, count] = steps[range];
			const end = Math.floor(Date.now() / 1000 / step) * step;
			const crashed = scenario === 'problems' && guest.name === 'paperless-ngx';
			return Array.from({ length: count }, (_, i) => {
				const time = end - (count - 1 - i) * step;
				const stopped = guest.off || (crashed && time > start - 25 * 60);
				if (stopped) return { time, cpu: null, mem: null, netIn: null, netOut: null };
				const net = 4e4 + 6e6 * guest.cpu;
				return {
					time,
					cpu: clamp(guest.cpu * (1.1 + 0.8 * wave(vmid, time, 40 * step)), 0.002, 1),
					mem: guest.memGb * GB * clamp(guest.memUse + 0.06 * wave(vmid + 1, time, 70 * step), 0, 1),
					netIn: net * Math.exp(1.2 * wave(vmid + 2, time, 30 * step)),
					netOut: 1.8 * net * Math.exp(1.4 * wave(vmid + 3, time, 25 * step))
				};
			});
		},
		async withoutBackupJob() {
			check();
			return new Set(guests.filter((guest) => guest.noBackupJob).map((guest) => guest.vmid));
		},
		async backupJobs() {
			check();
			const exclude = guests.filter((guest) => guest.noBackupJob).map((guest) => guest.vmid);
			return [{ storage: 'backup-nas', node: null, all: true, vmids: [], exclude }];
		}
	};
}
