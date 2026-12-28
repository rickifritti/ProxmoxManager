import { pluralOf } from '../plural.ts';

const plural = pluralOf('de');

export default {
	title: 'Netzwerk',
	/** For example "12 Dienste in 2 Netzen auf 2 Hosts" */
	summary: (services: string, networks: number, hosts: number): string =>
		`${services} in ${plural(networks, { one: '1 Netz', other: `${networks} Netzen` })}${hosts > 0 ? ` auf ${plural(hosts, { one: '1 Host', other: `${hosts} Hosts` })}` : ''}`,
	headline: {
		good: 'Keine IP ist doppelt vergeben',
		double: (count: number): string => plural(count, { one: 'Eine IP ist doppelt vergeben', other: `${count} IPs sind doppelt vergeben` }),
		none: 'Keine IP bekannt'
	},
	/** Read aloud for the ring */
	ring: (known: number, all: number) => `Von ${known} der ${all} Dienste ist die IP bekannt`,
	known: (count: number): string => plural(count, { one: 'Von einem ist die IP bekannt.', other: `Von ${count} ist die IP bekannt.` }),
	search: 'Name, IP oder MAC suchen',
	notices: 'Hinweise',
	double: {
		title: (ip: string) => `${ip} ist doppelt vergeben`,
		text: (owners: string) => `${owners} haben dieselbe IP. Laufen sie gleichzeitig, sind sie schlecht oder gar nicht erreichbar. Ändere das in Proxmox.`,
		badge: 'doppelt'
	},
	unreadable: (names: string) => `Gerade nicht lesbar: ${names}.`,
	gateway: (address: string) => `Gateway ${address}`,
	/** A small mark behind the name of a service that is off */
	off: 'aus',
	disconnected: 'getrennt',
	notFound: 'Nichts gefunden. Geräte außerhalb von Proxmox kennt die App nicht.',
	empty: 'Kein Dienst hat eine Netzwerkkarte.',
	without: (names: string) => `Ohne Netzwerkkarte: ${names}.`,
	hosts: 'Hosts',
	aboutHosts: 'Welche Netzwerkkarte zu welcher Bridge gehört',
	noBridge: 'Keine Bridge sichtbar',
	bridgesHidden: 'Bridges fehlen hier wahrscheinlich, weil der API-Token sie nicht sehen darf. Dafür braucht die Rolle zusätzlich das Leserecht SDN.Audit.',
	missing: {
		title: 'Was hier fehlt',
		devices: 'Router, Handys und andere Geräte. Eine IP, die hier nicht steht, ist deshalb nicht sicher frei.',
		vms: 'Die IP von VMs. Sie ist nur in der VM selbst sichtbar.'
	},
	/** The names of the networks */
	group: { noVlan: 'Ohne VLAN', vlan: (id: number) => `VLAN ${id}`, noBridge: 'Ohne Bridge' },
	host: (name: string) => `Host ${name}`,
	noCard: 'keine Netzwerkkarte',
	noIp: { unknown: 'IP unbekannt', none: 'Keine IP', off: 'Keine IP, solange aus' },
	/** How a service gets its address. One short word each, the column is narrow. */
	how: { vm: 'VM', fixed: 'fest', dhcp: 'DHCP', own: 'selbst' },
	showAll: 'Alle Netze ansehen'
};
