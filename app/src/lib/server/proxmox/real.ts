import type { Overview, ThinPool } from '../../types.ts';
import type { ProxmoxConfig } from '../config.ts';
import { cached } from '../cache.ts';
import { ProxmoxClient } from './client.ts';
import {
	parseBackupJobs,
	parseCluster,
	parseConfig,
	num,
	parseGuests,
	parseHistory,
	parseInterfaces,
	parseNodeDetails,
	parseNodeNetwork,
	parseNodes,
	parsePools,
	parsePoolStorages,
	parsePrivileges,
	parseSnapshots,
	parseStatus,
	parseStorageHistory,
	parseStorages,
	parseTaskResult,
	parseTasks,
	refusesSnapshots,
	rows
} from './parse.ts';
import { ProxmoxError, type GuestRef, type ProxmoxSource } from './source.ts';

const guestPath = (guest: GuestRef) =>
	`/nodes/${encodeURIComponent(guest.node)}/${guest.type}/${guest.vmid}`;

const nodePath = (name: string) => `/nodes/${encodeURIComponent(name)}`;

export function createRealSource(config: ProxmoxConfig): ProxmoxSource {
	const client = new ProxmoxClient(config);

	const readConfig = cached(60_000, async (path: string, type: 'lxc' | 'qemu') =>
		parseConfig(await client.get(`${path}/config`), type)
	);
	// Proxmox looks at every disk of the container. If it does not answer, the update itself finds out.
	const readNoSnapshot = cached(60_000, async (path: string) =>
		refusesSnapshots(await client.get(`${path}/feature`, { feature: 'snapshot' }).catch(() => null))
	);
	// Every call starts `lvs` on the host, so it is asked less often than the rest.
	const readPools = cached(60_000, async (node: string) =>
		parsePools(node, await client.get(`/nodes/${encodeURIComponent(node)}/disks/lvmthin`))
	);

	async function overview(): Promise<Overview> {
		const [resourceData, clusterData] = await Promise.all([
			client.get('/cluster/resources'),
			client.get('/cluster/status')
		]);
		const resources = rows(resourceData);
		const nodes = parseNodes(resources);
		const guests = parseGuests(resources);
		const online = nodes.filter((node) => node.online).map((node) => node.name);

		const pools: ThinPool[] = [];
		const poolErrors: Overview['poolErrors'] = [];
		await Promise.all([
			...online.map(async (node) => {
				try {
					pools.push(...(await readPools(node)));
				} catch (error) {
					poolErrors.push({ node, detail: error instanceof Error ? error.message : String(error) });
				}
			}),
			// A stopped guest is only a problem if it should start with its host.
			...guests
				.filter((guest) => guest.status === 'stopped' && online.includes(guest.node))
				.map(async (guest) => {
					try {
						guest.autostart = (await readConfig(guestPath(guest), guest.type)).autostart;
					} catch {
						guest.autostart = null;
					}
				})
		]);
		pools.sort((a, b) => a.node.localeCompare(b.node) || a.name.localeCompare(b.name));
		return {
			...parseCluster(clusterData),
			nodes,
			guests,
			pools,
			poolErrors,
			storages: parseStorages(resources)
		};
	}

	const taskPath = (node: string, upid: string) =>
		`/nodes/${encodeURIComponent(node)}/tasks/${encodeURIComponent(upid)}`;

	return {
		overview,
		status: async (guest) => {
			const row = (await client.get(`${guestPath(guest)}/status/current`)) as Record<string, unknown>;
			return { status: parseStatus(row.status), uptime: num(row.uptime) };
		},
		tasks: async () => parseTasks(await client.get('/cluster/tasks')),
		task: async (node, upid) => {
			const row = (await client.get(`${taskPath(node, upid)}/status`)) as Record<string, unknown>;
			if (row.status === 'running') return { state: 'running', result: null };
			const result = typeof row.exitstatus === 'string' ? row.exitstatus : null;
			return { state: parseTaskResult(result), result };
		},
		nodeTasks: async (node, since) =>
			parseTasks(
				await client.get(`${nodePath(node)}/tasks`, { source: 'all', since: String(since), limit: '5000' })
			),
		// For Proxmox, a limit of 0 means no limit.
		taskLog: async (node, upid, all = false) =>
			rows(await client.get(`${taskPath(node, upid)}/log`, { limit: all ? '0' : '500' })).map((row) =>
				String(row.t ?? '')
			),
		poolStorages: async () => parsePoolStorages(await client.get('/storage')),
		storageHistory: async (node, storage) =>
			parseStorageHistory(
				await client.get(`${nodePath(node)}/storage/${encodeURIComponent(storage)}/rrddata`, {
					timeframe: 'month',
					cf: 'AVERAGE'
				})
			),
		privileges: async () => parsePrivileges(await client.get('/access/permissions')),
		power: async (guest, action) => {
			// Otherwise a shutdown that hangs would block the hard stop. HA refuses the option.
			const params: Record<string, string> =
				action === 'stop' && !guest.ha ? { 'overrule-shutdown': '1' } : {};
			const upid = await client.post(`${guestPath(guest)}/status/${action}`, params);
			if (typeof upid !== 'string') {
				throw new ProxmoxError('other', 'Proxmox returned no task', true);
			}
			return upid;
		},
		config: async (guest) => {
			const path = guestPath(guest);
			const [config, refused] = await Promise.all([readConfig(path, guest.type), guest.type === 'lxc' && readNoSnapshot(path)]);
			return { ...config, noSnapshot: config.noSnapshot ?? (refused ? 'storage' : null) };
		},
		snapshots: async (guest) => parseSnapshots(await client.get(`${guestPath(guest)}/snapshot`)),
		interfaces: async (guest) =>
			guest.type === 'lxc'
				? parseInterfaces(await client.get(`${guestPath(guest)}/interfaces`))
				: [],
		node: async (name) => parseNodeDetails(await client.get(`${nodePath(name)}/status`)),
		nodeNetwork: async (name) => parseNodeNetwork(await client.get(`${nodePath(name)}/network`)),
		nodeHistory: async (name, range) =>
			parseHistory(
				await client.get(`${nodePath(name)}/rrddata`, { timeframe: range, cf: 'AVERAGE' })
			),
		history: async (guest, range) =>
			parseHistory(
				await client.get(`${guestPath(guest)}/rrddata`, { timeframe: range, cf: 'AVERAGE' })
			),
		withoutBackupJob: async () =>
			new Set(
				rows(await client.get('/cluster/backup-info/not-backed-up')).map((row) => Number(row.vmid))
			),
		backupJobs: async () => parseBackupJobs(rows(await client.get('/cluster/backup')))
	};
}
