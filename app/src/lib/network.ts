import { locale, t } from './i18n/index.ts';
import type { GuestInterface, GuestNet, NodeInterface, Service } from './types.ts';

/** What is known about the network of one service. null: could not be read. */
export interface ServiceNetwork {
	service: Pick<Service, 'vmid' | 'title' | 'name' | 'type' | 'node' | 'status'>;
	nets: GuestNet[] | null;
	/** Empty while the service is off */
	live: GuestInterface[] | null;
}

export interface NetworkRow {
	key: string;
	vmid: number;
	title: string;
	name: string;
	node: string;
	running: boolean;
	/** Only set if a service has several interfaces */
	port: string | null;
	bridge: string | null;
	mac: string | null;
	/** Without the length of the network */
	ip: string | null;
	/** Why there is no address */
	noIp: string;
	how: string;
	connected: boolean;
	double: boolean;
}

export interface NetworkGroup {
	key: string;
	title: string;
	subnets: string[];
	gateways: string[];
	rows: NetworkRow[];
}

export interface HostNetwork {
	name: string;
	address: string | null;
	bridges: { name: string; via: string }[];
}

export interface NetworkPlan {
	groups: NetworkGroup[];
	/** The same address more than once in one network */
	doubles: { ip: string; owners: string[] }[];
	hosts: HostNetwork[];
	unreadable: string[];
	withoutNet: string[];
}

const bare = (address: string) => address.split('/')[0]!;
const isV4 = (address: string) => /^\d{1,3}(\.\d{1,3}){3}(\/\d+)?$/.test(address);
const toNumber = (ip: string) => ip.split('.').reduce((sum, part) => sum * 256 + Number(part), 0);

/** "192.168.1.65/24" is part of "192.168.1.0/24" */
export function subnetOf(address: string): string | null {
	const [ip = '', length] = address.split('/');
	const bits = Number(length);
	if (!isV4(address) || length === undefined || bits < 1 || bits > 32) return null;
	const size = 2 ** (32 - bits);
	const first = Math.floor(toNumber(ip) / size) * size;
	return `${[24, 16, 8, 0].map((shift) => Math.floor(first / 2 ** shift) % 256).join('.')}/${bits}`;
}

const fixed = (value: string | null) => (value && !['dhcp', 'manual', 'auto'].includes(value) ? value : null);

function addressOf(net: GuestNet, live: GuestInterface[]): string | null {
	const now = live.find((entry) => (net.mac !== null && entry.mac === net.mac) || entry.name === net.name)?.addresses ?? [];
	const known = [...now, fixed(net.ip), fixed(net.ip6)].filter((address) => address !== null);
	// Every interface has an fe80 address, and it says nothing.
	return known.find(isV4) ?? known.find((address) => !/^fe80:/i.test(address)) ?? null;
}

const compareIp = (a: string | null, b: string | null) => {
	if (a === null || b === null) return Number(a === null) - Number(b === null);
	if (isV4(a) && isV4(b)) return toNumber(a) - toNumber(b);
	return Number(isV4(b)) - Number(isV4(a)) || a.localeCompare(b);
};

const isBridge = (entry: NodeInterface) => /bridge/i.test(entry.type);

/** The address under which a host is reached: the one next to its gateway */
export function hostAddress(interfaces: NodeInterface[]): string | null {
	const main = interfaces.find((entry) => entry.gateway && entry.addresses.length > 0) ?? interfaces.find((entry) => isBridge(entry) && entry.addresses.length > 0);
	return main ? bare(main.addresses[0]!) : null;
}

function describeHost(name: string, interfaces: NodeInterface[]): HostNetwork {
	const bridges = interfaces.filter(isBridge);
	return {
		name,
		address: hostAddress(interfaces),
		bridges: bridges.map((bridge) => ({
			name: bridge.name,
			via:
				bridge.ports
					.map((port) => {
						const parts = interfaces.find((entry) => entry.name === port)?.ports ?? [];
						return parts.length > 0 ? `${port} (${parts.join(', ')})` : port;
					})
					.join(', ') || t().network.noCard
		}))
	};
}

/**
 * Sorts all services by the network they are in. Bridges with the same name are
 * taken for the same network on every host, which is what Proxmox expects in a cluster.
 */
export function planNetwork(services: ServiceNetwork[], hosts: { name: string; interfaces: NodeInterface[] }[]): NetworkPlan {
	const text = t().network;
	const groups = new Map<string, NetworkGroup & { bridge: string | null; vlan: number | null; addresses: string[] }>();
	for (const { service, nets, live } of services) {
		for (const net of nets ?? []) {
			const key = `${net.bridge ?? ''}/${net.vlan ?? ''}`;
			const group = groups.get(key) ?? {
				key, title: '', bridge: net.bridge, vlan: net.vlan, subnets: [], gateways: [], addresses: [], rows: []
			};
			groups.set(key, group);
			const address = addressOf(net, live ?? []);
			const running = service.status === 'running';
			if (address) group.addresses.push(address);
			if (net.gateway) group.gateways.push(net.gateway);
			group.rows.push({
				key: `${service.vmid}/${net.name}`,
				vmid: service.vmid,
				title: service.title,
				name: service.name,
				node: service.node,
				running,
				port: nets!.length > 1 ? net.name : null,
				bridge: net.bridge,
				mac: net.mac,
				ip: address && bare(address),
				noIp: service.type === 'qemu' || live === null ? text.noIp.unknown : running ? text.noIp.none : text.noIp.off,
				how: service.type === 'qemu' ? text.how.vm : fixed(net.ip) ? text.how.fixed : net.ip === 'dhcp' ? text.how.dhcp : text.how.own,
				connected: net.connected,
				double: false
			});
		}
	}

	const doubles: NetworkPlan['doubles'] = [];
	const several = new Set([...groups.values()].map((group) => group.bridge)).size > 1;
	for (const group of groups.values()) {
		const vlan = group.vlan === null ? text.group.noVlan : text.group.vlan(group.vlan);
		group.title = group.bridge === null ? text.group.noBridge : several ? `${vlan} · ${group.bridge}` : vlan;
		const owners = new Map<string, string[]>();
		const own = (ip: string, owner: string) => owners.set(ip, [...(owners.get(ip) ?? []), owner]);
		for (const row of group.rows) if (row.ip) own(row.ip, row.title);
		if (group.vlan === null && group.bridge !== null) {
			for (const { name, interfaces } of hosts) {
				const bridge = interfaces.find((entry) => isBridge(entry) && entry.name === group.bridge);
				for (const address of bridge?.addresses ?? []) {
					group.addresses.push(address);
					own(bare(address), text.host(name));
				}
				if (bridge?.gateway) group.gateways.push(bridge.gateway);
			}
		}
		if (group.bridge !== null) {
			for (const [ip, names] of owners) if (names.length > 1) doubles.push({ ip, owners: names });
			for (const row of group.rows) row.double = row.ip !== null && owners.get(row.ip)!.length > 1;
		}
		group.subnets = [...new Set(group.addresses.map(subnetOf).filter((subnet) => subnet !== null))].sort(compareSubnet);
		group.gateways = [...new Set(group.gateways)].sort(compareIp);
		group.rows.sort((a, b) => compareIp(a.ip, b.ip) || a.title.localeCompare(b.title, locale()));
	}

	return {
		groups: [...groups.values()]
			.sort(
				(a, b) =>
					Number(a.bridge === null) - Number(b.bridge === null) ||
					(a.bridge ?? '').localeCompare(b.bridge ?? '', 'en', { numeric: true }) ||
					(a.vlan ?? 0) - (b.vlan ?? 0)
			)
			.map(({ key, title, subnets, gateways, rows }) => ({ key, title, subnets, gateways, rows })),
		doubles: doubles.sort((a, b) => compareIp(a.ip, b.ip)),
		hosts: hosts.map(({ name, interfaces }) => describeHost(name, interfaces)),
		unreadable: services.filter(({ nets }) => nets === null).map(({ service }) => service.title),
		withoutNet: services.filter(({ nets }) => nets?.length === 0).map(({ service }) => service.title)
	};
}

const compareSubnet = (a: string, b: string) => compareIp(bare(a), bare(b));

const plain = (text: string) => text.toLowerCase().trim();

/** Finds a name, number, address or MAC, whichever way the MAC is written. */
export function matchesNetwork(row: NetworkRow, query: string): boolean {
	const typed = plain(query);
	if (!typed) return true;
	return (
		[row.title, row.name, String(row.vmid), row.ip ?? ''].some((text) => plain(text).includes(typed)) || matchesMac(row, query)
	);
}

export function matchesMac(row: NetworkRow, query: string): boolean {
	const typed = plain(query).replace(/[:\-.]/g, '');
	// Short input would hit nearly every MAC. Dots in groups of three belong to an address.
	if (typed.length < 4 || !/^[0-9a-f]+$/.test(typed) || /^[\d.]+$/.test(plain(query))) return false;
	return plain(row.mac ?? '').replaceAll(':', '').includes(typed);
}
