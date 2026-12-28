import type {
	BackupJob,
	ClusterNode,
	Guest,
	GuestConfig,
	GuestInterface,
	GuestNet,
	GuestStatus,
	HistoryPoint,
	NodeDetails,
	NodeInterface,
	PoolStorage,
	Snapshot,
	StorageInfo,
	StoragePoint,
	Task,
	ThinPool
} from '../../types.ts';
import { ProxmoxError } from './source.ts';

/** Proxmox answers are checked field by field: missing values become null, never 0. */
type Raw = Record<string, unknown>;

export function rows(value: unknown): Raw[] {
	if (!Array.isArray(value)) throw new ProxmoxError('other', 'Unexpected answer: not a list');
	return value.filter((row): row is Raw => typeof row === 'object' && row !== null);
}

export function num(value: unknown): number | null {
	if (value === null || value === undefined || value === '') return null;
	const parsed = Number(value);
	return Number.isFinite(parsed) ? parsed : null;
}

const str = (value: unknown): string | null =>
	typeof value === 'string' && value !== '' ? value : null;

const flag = (value: unknown): boolean => value === true || value === 1 || value === '1';

const list = (value: unknown, separator: RegExp): string[] =>
	(str(value) ?? '')
		.split(separator)
		.map((part) => part.trim())
		.filter(Boolean);

export const parseStatus = (value: unknown): GuestStatus =>
	value === 'running' || value === 'stopped' ? value : 'unknown';

/** Jobs for a whole pool do not say which guests they cover, so they match nothing. */
export const parseBackupJobs = (jobs: Raw[]): BackupJob[] =>
	jobs.flatMap((row) => {
		const storage = str(row.storage);
		if (!storage || (row.enabled !== undefined && !flag(row.enabled))) return [];
		return [
			{
				storage,
				node: str(row.node),
				all: flag(row.all),
				vmids: list(String(row.vmid ?? ''), /[,;\s]+/).map(Number),
				exclude: list(String(row.exclude ?? ''), /[,;\s]+/).map(Number)
			}
		];
	});

export function parseGuests(resources: Raw[]): Guest[] {
	const guests: Guest[] = [];
	for (const row of resources) {
		const vmid = num(row.vmid);
		const node = str(row.node);
		if ((row.type !== 'lxc' && row.type !== 'qemu') || vmid === null || !node) continue;
		if (flag(row.template)) continue;
		const status = parseStatus(row.status);
		const running = status === 'running';
		guests.push({
			vmid,
			type: row.type,
			name: str(row.name) ?? `${row.type === 'lxc' ? 'Container' : 'VM'} ${vmid}`,
			node,
			status,
			cpu: running ? num(row.cpu) : null,
			cores: num(row.maxcpu),
			mem: running ? num(row.mem) : null,
			maxMem: num(row.maxmem),
			// Proxmox reports 0 for VMs because it cannot look inside their disks.
			disk: running && row.type === 'lxc' ? num(row.disk) : null,
			maxDisk: num(row.maxdisk),
			uptime: running ? num(row.uptime) : null,
			tags: list(row.tags, /[;, ]/),
			lock: str(row.lock),
			autostart: null,
			ha: str(row.hastate) !== null && row.hastate !== 'ignored'
		});
	}
	return guests.sort((a, b) => a.vmid - b.vmid);
}

export function parseNodes(resources: Raw[]): ClusterNode[] {
	return resources
		.filter((row) => row.type === 'node' && str(row.node))
		.map((row) => ({
			name: String(row.node),
			online: row.status === 'online',
			cpu: num(row.cpu),
			cores: num(row.maxcpu),
			mem: num(row.mem),
			maxMem: num(row.maxmem),
			uptime: num(row.uptime)
		}))
		.sort((a, b) => a.name.localeCompare(b.name));
}

export function parseStorages(resources: Raw[]): StorageInfo[] {
	const seen = new Map<string, StorageInfo>();
	for (const row of resources) {
		const name = str(row.storage);
		if (row.type !== 'storage' || !name) continue;
		const node = flag(row.shared) ? null : str(row.node);
		const available = row.status === 'available';
		const key = `${node ?? '*'}/${name}`;
		// Shared storage is listed once per node. Keep an entry that is available.
		if (seen.get(key)?.available) continue;
		seen.set(key, {
			name,
			node,
			type: str(row.plugintype) ?? '?',
			content: list(row.content, /,/),
			used: available ? num(row.disk) : null,
			size: available ? num(row.maxdisk) : null,
			available,
			via: available ? str(row.node) : null
		});
	}
	return [...seen.values()].sort(
		(a, b) => (a.node ?? '').localeCompare(b.node ?? '') || a.name.localeCompare(b.name)
	);
}

export function parsePools(node: string, value: unknown): ThinPool[] {
	return rows(value).map((row) => {
		const size = num(row.lv_size);
		const used = num(row.used);
		const metaSize = num(row.metadata_size);
		const metaUsed = num(row.metadata_used);
		if (size === null || used === null || metaSize === null || metaUsed === null) {
			throw new ProxmoxError('other', `Thin pool on ${node}: usage is missing in the answer`);
		}
		return {
			node,
			vg: str(row.vg) ?? '?',
			name: str(row.lv) ?? '?',
			size,
			used,
			metaSize,
			metaUsed
		};
	});
}

export function parsePoolStorages(value: unknown): PoolStorage[] {
	return rows(value).flatMap((row) => {
		const [storage, vg, pool] = [str(row.storage), str(row.vgname), str(row.thinpool)];
		if (row.type !== 'lvmthin' || !storage || !vg || !pool) return [];
		const nodes = list(row.nodes, /,/);
		return [{ storage, vg, pool, nodes: nodes.length > 0 ? nodes : null }];
	});
}

export function parseStorageHistory(value: unknown): StoragePoint[] {
	return rows(value)
		.flatMap((row) => {
			const [time, used] = [num(row.time), num(row.used)];
			return time === null || used === null ? [] : [{ time, used }];
		})
		.sort((a, b) => a.time - b.time);
}

export function parseCluster(value: unknown): { clusterName: string | null; quorate: boolean | null } {
	const cluster = rows(value).find((row) => row.type === 'cluster');
	return cluster
		? { clusterName: str(cluster.name), quorate: flag(cluster.quorate) }
		: { clusterName: null, quorate: null };
}

/** An extra disk of a container is only saved if that is turned on, a disk of a VM unless it is turned off. */
function unsavedDisks(config: Raw, type: 'lxc' | 'qemu'): string[] {
	const disk = type === 'lxc' ? /^mp\d+$/ : /^(scsi|virtio|sata|ide)\d+$/;
	return Object.entries(config)
		.filter(([key]) => disk.test(key))
		.sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))
		.flatMap(([key, value]) => {
			const [source = '', ...options] = (str(value) ?? '').split(',');
			// Folders of the host start with "/", and a CD is not a disk.
			if (!source.includes(':') || source.startsWith('/') || options.includes('media=cdrom')) return [];
			const saved = type === 'lxc' ? options.includes('backup=1') : !options.includes('backup=0');
			const path = options.find((option) => option.startsWith('mp='))?.slice(3);
			return saved ? [] : [path ? `${path} (${key})` : key];
		});
}

/** Only picks what the app shows. Notes and environment variables may hold secrets. */
export function parseConfig(value: unknown, type: 'lxc' | 'qemu'): GuestConfig {
	const config = (typeof value === 'object' && value !== null ? value : {}) as Raw;
	const bindMounts = Object.entries(config)
		.filter(([key]) => type === 'lxc' && /^mp\d+$/.test(key))
		.map(([, mount]) => (str(mount) ?? '').split(',')[0] ?? '')
		.filter((source) => source.startsWith('/'));
	return {
		autostart: flag(config.onboot),
		osType: str(config.ostype),
		unprivileged: type === 'lxc' ? flag(config.unprivileged) : null,
		bindMounts,
		unsavedDisks: unsavedDisks(config, type),
		noSnapshot: bindMounts.length > 0 ? 'folder' : null,
		nets: Object.entries(config)
			.filter(([key]) => /^net\d+$/.test(key))
			.sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))
			.map(([key, value]) => parseNet(key, str(value) ?? ''))
	};
}

/** Whether Proxmox can make a snapshot. Only a clear no counts. */
export const refusesSnapshots = (value: unknown): boolean => {
	const answer = (typeof value === 'object' && value !== null ? value : {}) as Raw;
	return 'hasFeature' in answer && !flag(answer.hasFeature);
};

/** "name=eth0,bridge=vmbr0,hwaddr=BC:24:…" for containers, "virtio=BC:24:…,bridge=vmbr0" for VMs */
function parseNet(key: string, value: string): GuestNet {
	const options = new Map(
		value.split(',').map((part): [string, string] => {
			const at = part.indexOf('=');
			return at < 0 ? [part, ''] : [part.slice(0, at), part.slice(at + 1)];
		})
	);
	const mac = /(?:^|[,=])((?:[0-9a-f]{2}:){5}[0-9a-f]{2})(?:,|$)/i.exec(value)?.[1];
	return {
		name: options.get('name') || key,
		mac: mac?.toUpperCase() ?? null,
		bridge: options.get('bridge') || null,
		vlan: num(options.get('tag')),
		firewall: flag(options.get('firewall')),
		ip: options.get('ip') || null,
		ip6: options.get('ip6') || null,
		gateway: options.get('gw') || null,
		rate: num(options.get('rate')),
		connected: !flag(options.get('link_down'))
	};
}

export function parseSnapshots(value: unknown): Snapshot[] {
	return rows(value)
		.filter((row) => str(row.name) && row.name !== 'current')
		.map((row) => ({
			name: String(row.name),
			createdAt: num(row.snaptime),
			description: (str(row.description) ?? '').trim()
		}))
		.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

export function parseInterfaces(value: unknown): GuestInterface[] {
	return rows(value)
		.filter((row) => str(row.name) && row.name !== 'lo')
		.map((row) => ({
			name: String(row.name),
			mac: str(row.hwaddr)?.toUpperCase() ?? null,
			addresses: [str(row.inet), str(row.inet6)].filter(
				(address): address is string => address !== null
			)
		}));
}

const part = (value: unknown): Raw => (typeof value === 'object' && value !== null ? (value as Raw) : {});

export function parseNodeDetails(value: unknown): NodeDetails {
	const row = part(value);
	const [cpu, swap, root] = [part(row.cpuinfo), part(row.swap), part(row.rootfs)];
	return {
		cpuModel: str(cpu.model),
		sockets: num(cpu.sockets),
		cores: num(cpu.cores),
		threads: num(cpu.cpus),
		load: Array.isArray(row.loadavg)
			? row.loadavg.map(num).filter((load): load is number => load !== null)
			: [],
		swap: num(swap.used),
		maxSwap: num(swap.total),
		root: num(root.used),
		maxRoot: num(root.total),
		version: str(row.pveversion)?.split('/')[1] ?? null,
		kernel: str(part(row['current-kernel']).release)
	};
}

export function parseNodeNetwork(value: unknown): NodeInterface[] {
	return rows(value)
		.filter((row) => str(row.iface) && row.iface !== 'lo')
		.map((row) => ({
			name: String(row.iface),
			type: str(row.type) ?? 'unknown',
			active: flag(row.active),
			addresses: [str(row.cidr) ?? str(row.address), str(row.cidr6) ?? str(row.address6)].filter(
				(address): address is string => address !== null
			),
			gateway: str(row.gateway),
			ports: list(row.bridge_ports ?? row.slaves ?? row.ovs_ports ?? row['vlan-raw-device'], /\s+/),
			vlanAware: flag(row.bridge_vlan_aware),
			comment: str(row.comments)?.trim() || null
		}))
		.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
}

export function parseHistory(value: unknown): HistoryPoint[] {
	return rows(value)
		.map((row) => ({
			time: num(row.time) ?? 0,
			cpu: num(row.cpu),
			// Hosts call it memused, guests mem.
			mem: num(row.mem ?? row.memused),
			netIn: num(row.netin),
			netOut: num(row.netout)
		}))
		.filter((point) => point.time > 0)
		.sort((a, b) => a.time - b.time);
}

export function parseTaskResult(result: string | null): Task['state'] {
	if (result === 'OK') return 'ok';
	return result?.startsWith('WARNINGS') ? 'warnings' : 'failed';
}

export function parseTasks(value: unknown): Task[] {
	return rows(value)
		.flatMap((row): Task[] => {
			const upid = str(row.upid);
			const node = str(row.node);
			const type = str(row.type);
			const startedAt = num(row.starttime);
			if (!upid || !node || !type || startedAt === null) return [];
			const id = str(row.id) ?? '';
			const endedAt = num(row.endtime);
			const result = str(row.status);
			return [
				{
					upid,
					node,
					type,
					vmid: /^\d{3,9}$/.test(id) ? Number(id) : null,
					user: str(row.user) ?? '',
					startedAt,
					endedAt,
					state: endedAt === null ? 'running' : parseTaskResult(result),
					result: endedAt === null ? null : result
				}
			];
		})
		.sort((a, b) => b.startedAt - a.startedAt);
}

/** Proxmox lists the privileges for every path. Here it only counts whether there is one at all. */
export function parsePrivileges(data: unknown): string[] {
	const paths = Object.values((data ?? {}) as Record<string, unknown>);
	return [...new Set(paths.flatMap((entry) => (entry && typeof entry === 'object' ? Object.keys(entry) : [])))].sort();
}
