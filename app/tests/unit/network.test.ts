import { describe, expect, it } from 'vitest';
import { matchesNetwork, planNetwork, subnetOf, type ServiceNetwork } from '../../src/lib/network.ts';
import { withLanguage } from '../../src/lib/server/language.ts';
import type { GuestNet, NodeInterface } from '../../src/lib/types.ts';

const net = (change: Partial<GuestNet> = {}): GuestNet => ({
	name: 'eth0', mac: null, bridge: 'vmbr0', vlan: null, firewall: false, ip: 'dhcp', ip6: null, gateway: null, rate: null, connected: true, ...change
});
const service = (vmid: number, nets: GuestNet[] | null, addresses: string[] | null = [], change: Partial<ServiceNetwork['service']> = {}): ServiceNetwork => ({
	service: { vmid, title: `T${vmid}`, name: `t${vmid}`, type: 'lxc', node: 'pve-1', status: 'running', ...change },
	nets,
	live: addresses && [{ name: 'eth0', mac: null, addresses }]
});
const iface = (change: Partial<NodeInterface>): NodeInterface => ({
	name: 'vmbr0', type: 'bridge', active: true, addresses: [], gateway: null, ports: [], vlanAware: false, comment: null, ...change
});

describe('Netzwerk', () => {
	it('berechnet den Adressbereich', () => {
		expect(subnetOf('192.168.1.65/24')).toBe('192.168.1.0/24');
		expect(subnetOf('10.20.30.200/26')).toBe('10.20.30.192/26');
		expect(subnetOf('172.31.9.1/12')).toBe('172.16.0.0/12');
		for (const bad of ['192.168.1.65', 'fd00::1/64', '1.2.3.4/0', '1.2.3.4/40']) expect(subnetOf(bad)).toBeNull();
	});
	it('trennt nach VLAN und sortiert die IP als Zahl, Unbekanntes am Ende', () => {
		const { groups } = planNetwork(
			[
				service(1, [net({ vlan: 30 })], ['192.168.30.5/24']),
				service(2, [net()], []),
				service(3, [net()], ['192.168.1.100/24', 'fe80::1/64']),
				service(4, [net({ ip: '192.168.1.20/24', gateway: '192.168.1.1' })], [], { status: 'stopped' })
			],
			[]
		);
		expect(groups.map((group) => group.title)).toEqual(['Ohne VLAN', 'VLAN 30']);
		expect(groups[0]).toMatchObject({ subnets: ['192.168.1.0/24'], gateways: ['192.168.1.1'] });
		expect(groups[0]!.rows.map(({ vmid, ip, how }) => [vmid, ip, how])).toEqual([
			[4, '192.168.1.20', 'fest'], [3, '192.168.1.100', 'DHCP'], [2, null, 'DHCP']
		]);
	});
	it('erfindet keine Adresse und sagt, warum sie fehlt', () => {
		const { groups } = planNetwork(
			[
				service(1, [net()], ['fe80::1/64']),
				service(2, [net()], [], { status: 'stopped' }),
				service(3, [net()], null),
				service(4, [net({ ip: null })], [], { type: 'qemu' })
			],
			[]
		);
		expect(groups[0]!.rows.map(({ ip, noIp }) => ip ?? noIp)).toEqual(['Keine IP', 'Keine IP, solange aus', 'IP unbekannt', 'IP unbekannt']);
		expect(groups[0]!.subnets).toEqual([]);
	});
	it('meldet doppelte IPs nur im selben Netz, auch mit einem Host', () => {
		const same = net({ ip: '192.168.1.5/24' });
		const hosts = [{ name: 'pve-1', interfaces: [iface({ addresses: ['192.168.1.11/24'], gateway: '192.168.1.1' })] }];
		const plan = planNetwork(
			[service(1, [same]), service(2, [same]), service(3, [net({ ip: '192.168.1.5/24', vlan: 30 })]), service(4, [net({ ip: '192.168.1.11/24' })])],
			hosts
		);
		expect(plan.doubles).toEqual([
			{ ip: '192.168.1.5', owners: ['T1', 'T2'] },
			{ ip: '192.168.1.11', owners: ['T4', 'Host pve-1'] }
		]);
		expect(plan.groups[0]!.rows.map((row) => row.double)).toEqual([true, true, true]);
		expect(plan.groups[1]!.rows[0]!.double).toBe(false);
	});
	it('nennt die Bridge im Titel, sobald es mehrere gibt', () => {
		const { groups } = planNetwork([service(1, [net(), net({ name: 'eth1', bridge: 'vmbr1' })])], []);
		expect(groups.map((group) => group.title)).toEqual(['Ohne VLAN · vmbr0', 'Ohne VLAN · vmbr1']);
		expect(groups.map((group) => group.rows[0]!.port)).toEqual(['eth0', 'eth1']);
	});
	it('benennt Netze und fehlende Adressen auf Englisch', () => {
		const { groups, hosts } = withLanguage('en', () =>
			planNetwork([service(1, [net(), net({ name: 'eth1', bridge: null })]), service(2, [net({ ip: '10.0.0.5/8' })], [], { status: 'stopped' }), service(3, [net({ ip: null })], [], { status: 'stopped' })], [{ name: 'pve-1', interfaces: [iface({})] }])
		);
		expect(groups.map((group) => group.title)).toEqual(['No VLAN · vmbr0', 'No bridge']);
		expect(groups[0]!.rows.map(({ ip, noIp, how }) => [ip ?? noIp, how])).toEqual([['10.0.0.5', 'static'], ['No IP', 'DHCP'], ['No IP while off', 'manual']]);
		expect(hosts[0]!.bridges).toEqual([{ name: 'vmbr0', via: 'no network card' }]);
	});
	it('nennt, was nicht lesbar ist oder keine Netzwerkkarte hat', () => {
		expect(planNetwork([service(1, null), service(2, [])], [])).toMatchObject({ groups: [], unreadable: ['T1'], withoutNet: ['T2'] });
	});
	it('zeigt die Netzwerkkarten hinter Bridge und Bündel', () => {
		const interfaces = [iface({ name: 'bond0', type: 'bond', ports: ['enp2s0', 'enp3s0'] }), iface({ ports: ['bond0'], addresses: ['10.0.0.2/8'] }), iface({ name: 'vmbr1' })];
		expect(planNetwork([], [{ name: 'pve-2', interfaces }]).hosts).toEqual([
			{ name: 'pve-2', address: '10.0.0.2', bridges: [{ name: 'vmbr0', via: 'bond0 (enp2s0, enp3s0)' }, { name: 'vmbr1', via: 'keine Netzwerkkarte' }] }
		]);
	});
	it('findet Name, Nummer, IP und jede Schreibweise der MAC', () => {
		const row = planNetwork([service(65, [net({ mac: 'BC:24:11:0A:41:99' })], ['192.168.1.65/24'])], []).groups[0]!.rows[0]!;
		for (const hit of ['', ' t65 ', '65', '1.65', 'bc:24:11', 'BC-24-11-0a', '110a41']) expect(matchesNetwork(row, hit), hit).toBe(true);
		for (const miss of ['jelly', '192.168.2', '24.11', 'bc:25']) expect(matchesNetwork(row, miss), miss).toBe(false);
	});
});
