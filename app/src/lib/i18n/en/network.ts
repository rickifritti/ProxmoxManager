import type { Texts } from '../index.ts';
import { pluralOf } from '../plural.ts';

const plural = pluralOf('en');

export default {
	title: 'Network',
	summary: (services, networks, hosts) =>
		`${services} in ${plural(networks, { one: '1 network', other: `${networks} networks` })}${hosts > 0 ? ` on ${plural(hosts, { one: '1 host', other: `${hosts} hosts` })}` : ''}`,
	headline: {
		good: 'No IP is used twice',
		double: (count) => plural(count, { one: 'One IP is used more than once', other: `${count} IPs are used more than once` }),
		none: 'No known IPs'
	},
	ring: (known, all) => `The IP of ${known} out of ${all} services is known`,
	known: (count) => plural(count, { one: 'The IP of one is known.', other: `The IPs of ${count} are known.` }),
	search: 'Search for a name, IP or MAC',
	notices: 'Notices',
	double: {
		title: (ip) => `${ip} is used more than once`,
		text: (owners) => `${owners} have the same IP. If they run at the same time, they are hard to reach or cannot be reached at all. Change this in Proxmox.`,
		badge: 'duplicate'
	},
	unreadable: (names) => `Cannot be read right now: ${names}.`,
	gateway: (address) => `Gateway ${address}`,
	off: 'off',
	disconnected: 'disconnected',
	notFound: 'Nothing found. The app does not know devices outside of Proxmox.',
	empty: 'No service has a network interface.',
	without: (names) => `Without a network interface: ${names}.`,
	hosts: 'Hosts',
	aboutHosts: 'Which network card is behind the bridge',
	noBridge: 'No bridge visible',
	bridgesHidden: 'Bridges are probably missing here because the API token is not allowed to see them. The role also needs the read permission SDN.Audit.',
	missing: {
		title: 'What is missing here',
		devices: 'Routers, phones and other devices. So an IP that is not listed here may still be in use.',
		vms: 'The IPs of VMs. They are only visible inside the VM.'
	},
	group: { noVlan: 'No VLAN', vlan: (id) => `VLAN ${id}`, noBridge: 'No bridge' },
	host: (name) => `Host ${name}`,
	noCard: 'no network card',
	noIp: { unknown: 'IP unknown', none: 'No IP', off: 'No IP while off' },
	how: { vm: 'VM', fixed: 'static', dhcp: 'DHCP', own: 'manual' },
	showAll: 'Show all networks'
} satisfies Texts['network'];
