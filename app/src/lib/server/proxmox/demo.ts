import type { ClusterNode, Guest, GuestType, HistoryRange, Overview, ThinPool } from '../../types.ts';
import { ProxmoxError, type ProxmoxSource } from './source.ts';

export const demoScenarios = {
	problems: 'Zwei Probleme',
	healthy: 'Alles läuft',
	'node-offline': 'Ein Host offline',
	unreachable: 'Proxmox nicht erreichbar'
} as const;

export type DemoScenario = keyof typeof demoScenarios;

export const isDemoScenario = (value: unknown): value is DemoScenario =>
	typeof value === 'string' && Object.hasOwn(demoScenarios, value);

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
	snapshot?: string;
	noBackupJob?: boolean;
	community?: boolean;
}

const guests: DemoGuest[] = [
	{ vmid: 101, type: 'lxc', name: 'adguard', node: 'pve-1', cores: 1, memGb: 0.5, memUse: 0.31, diskGb: 4, diskUse: 0.42, cpu: 0.02, days: 41, community: true },
	{ vmid: 102, type: 'lxc', name: 'nginxproxymanager', node: 'pve-1', cores: 2, memGb: 1, memUse: 0.44, diskGb: 8, diskUse: 0.37, cpu: 0.03, days: 41, community: true },
	{ vmid: 103, type: 'lxc', name: 'vaultwarden', node: 'pve-1', cores: 1, memGb: 0.5, memUse: 0.27, diskGb: 6, diskUse: 0.22, cpu: 0.01, days: 12, community: true, snapshot: 'vor-umbau' },
	{ vmid: 104, type: 'lxc', name: 'jellyfin', node: 'pve-1', cores: 4, memGb: 4, memUse: 0.52, diskGb: 24, diskUse: 0.58, cpu: 0.18, days: 6, community: true, bindMounts: ['/mnt/medien'] },
	{ vmid: 105, type: 'lxc', name: 'grafana', node: 'pve-1', cores: 1, memGb: 1, memUse: 0.35, diskGb: 6, diskUse: 0.41, cpu: 0.04, days: 41, community: true },
	{ vmid: 201, type: 'lxc', name: 'paperless-ngx', node: 'pve-2', cores: 2, memGb: 3, memUse: 0.48, diskGb: 16, diskUse: 0.55, cpu: 0.05, days: 9, community: true, snapshot: 'vor-import' },
	{ vmid: 202, type: 'lxc', name: 'immich', node: 'pve-2', cores: 4, memGb: 6, memUse: 0.63, diskGb: 60, diskUse: 0.61, cpu: 0.22, days: 9, community: true, bindMounts: ['/mnt/fotos'] },
	{ vmid: 203, type: 'lxc', name: 'mealie', node: 'pve-2', cores: 1, memGb: 1, memUse: 0.38, diskGb: 8, diskUse: 0.29, cpu: 0.01, days: 23, community: true },
	{ vmid: 204, type: 'qemu', name: 'windows-11', node: 'pve-2', cores: 6, memGb: 16, memUse: 0.4, diskGb: 120, diskUse: 0, cpu: 0.1, days: 0, off: true, noBackupJob: true },
	{ vmid: 205, type: 'lxc', name: 'uptimekuma', node: 'pve-2', cores: 1, memGb: 1, memUse: 0.22, diskGb: 4, diskUse: 0.48, cpu: 0.03, days: 23, community: true },
	{ vmid: 301, type: 'qemu', name: 'openmediavault', node: 'pve-3', cores: 2, memGb: 4, memUse: 0.57, diskGb: 32, diskUse: 0, cpu: 0.06, days: 88 },
	{ vmid: 302, type: 'lxc', name: 'forgejo', node: 'pve-3', cores: 2, memGb: 2, memUse: 0.33, diskGb: 20, diskUse: 0.34, cpu: 0.02, days: 30, community: true },
	{ vmid: 303, type: 'lxc', name: 'postgresql', node: 'pve-3', cores: 2, memGb: 4, memUse: 0.66, diskGb: 20, diskUse: 0.47, cpu: 0.07, days: 30, community: true },
	{ vmid: 304, type: 'lxc', name: 'freshrss', node: 'pve-3', cores: 1, memGb: 0.5, memUse: 0.41, diskGb: 4, diskUse: 0.36, cpu: 0.01, days: 30, community: true },
	{ vmid: 305, type: 'lxc', name: 'testcontainer', node: 'pve-3', cores: 1, memGb: 0.5, memUse: 0.2, diskGb: 4, diskUse: 0.2, cpu: 0, days: 0, off: true, noBackupJob: true }
];

/** Smooth, repeatable movement between -1 and 1, so that values look alive but do not jump. */
const wave = (seed: number, time: number, period: number) =>
	0.6 * Math.sin((2 * Math.PI * time) / period + seed) +
	0.4 * Math.sin((2 * Math.PI * time) / (period / 3.7) + seed * 2.3);

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function createDemoSource(getScenario: () => DemoScenario): ProxmoxSource {
	const start = Math.floor(Date.now() / 1000);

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
		if (!guest) throw new ProxmoxError('other', `Dienst ${vmid} gibt es nicht`);
		return guest;
	}

	function toGuest(entry: DemoGuest, scenario: DemoScenario, now: number): Guest {
		const offline = scenario === 'node-offline' && entry.node === 'pve-3';
		const crashed = scenario === 'problems' && entry.name === 'paperless-ngx';
		const status = offline ? 'unknown' : entry.off || crashed ? 'stopped' : 'running';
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
			uptime: running ? entry.days * DAY + 11_520 + (now - start) : null,
			tags: entry.community ? ['community-script'] : [],
			lock: null,
			autostart: status === 'stopped' ? !entry.off : null
		};
	}

	async function overview(): Promise<Overview> {
		const scenario = check();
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
				pool('pve-1', 794, 0.46, 0.12),
				pool('pve-2', 1670, scenario === 'problems' ? 0.88 : 0.71, 0.24),
				pool('pve-3', 348, 0.39, 0.09)
			].filter((entry) => !offline(entry.node)),
			poolErrors: [],
			storages: [
				{ name: 'backup-nas', node: null, type: 'nfs', content: ['backup'], used: 2210 * GB, size: 3700 * GB, available: true },
				...nodes.map((node, i) => ({
					name: 'local',
					node: node.name,
					type: 'dir',
					content: ['iso', 'vztmpl'],
					used: node.online ? (18 + i * 9) * GB : null,
					size: node.online ? 94 * GB : null,
					available: node.online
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
		async config({ vmid, node }) {
			check(node);
			const guest = find(vmid);
			return {
				autostart: !guest.off,
				osType: guest.type === 'lxc' ? 'debian' : guest.name.startsWith('windows') ? 'win11' : 'l26',
				unprivileged: guest.type === 'lxc' ? true : null,
				bindMounts: guest.bindMounts ?? []
			};
		},
		async snapshots({ vmid, node }) {
			check(node);
			const { snapshot } = find(vmid);
			return snapshot
				? [{ name: snapshot, createdAt: start - 17 * DAY, description: 'Von Hand angelegt' }]
				: [];
		},
		async addresses({ vmid, node, type }) {
			check(node);
			return type === 'lxc' && !find(vmid).off ? [`192.168.1.${vmid % 250}`] : [];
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
				if (stopped) return { time, cpu: null, mem: null };
				return {
					time,
					cpu: clamp(guest.cpu * (1.1 + 0.8 * wave(vmid, time, 40 * step)), 0.002, 1),
					mem: guest.memGb * GB * clamp(guest.memUse + 0.06 * wave(vmid + 1, time, 70 * step), 0, 1)
				};
			});
		},
		async withoutBackupJob() {
			check();
			return new Set(guests.filter((guest) => guest.noBackupJob).map((guest) => guest.vmid));
		}
	};
}
