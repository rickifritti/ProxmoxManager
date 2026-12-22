import type { Overview, ThinPool } from '../../types.ts';
import type { ProxmoxConfig } from '../config.ts';
import { cached } from '../cache.ts';
import { ProxmoxClient } from './client.ts';
import {
	parseAddresses,
	parseCluster,
	parseConfig,
	parseGuests,
	parseHistory,
	parseNodes,
	parsePools,
	parseSnapshots,
	parseStorages,
	rows
} from './parse.ts';
import type { GuestRef, ProxmoxSource } from './source.ts';

const guestPath = (guest: GuestRef) =>
	`/nodes/${encodeURIComponent(guest.node)}/${guest.type}/${guest.vmid}`;

export function createRealSource(config: ProxmoxConfig): ProxmoxSource {
	const client = new ProxmoxClient(config);

	const readConfig = cached(60_000, async (path: string, type: 'lxc' | 'qemu') =>
		parseConfig(await client.get(`${path}/config`), type)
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

	return {
		overview,
		config: (guest) => readConfig(guestPath(guest), guest.type),
		snapshots: async (guest) => parseSnapshots(await client.get(`${guestPath(guest)}/snapshot`)),
		addresses: async (guest) =>
			// VMs would need the guest agent, which a read-only token may not ask.
			guest.type === 'lxc'
				? parseAddresses(await client.get(`${guestPath(guest)}/interfaces`))
				: [],
		history: async (guest, range) =>
			parseHistory(
				await client.get(`${guestPath(guest)}/rrddata`, { timeframe: range, cf: 'AVERAGE' })
			),
		withoutBackupJob: async () =>
			new Set(
				rows(await client.get('/cluster/backup-info/not-backed-up')).map((row) => Number(row.vmid))
			)
	};
}
