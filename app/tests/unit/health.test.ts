import { describe, expect, it } from 'vitest';
import { createDemoSource, type DemoScenario } from '../../src/lib/server/proxmox/demo.ts';
import { assess, headline, toService, problemsText } from '../../src/lib/server/services/health.ts';
import type { Guest, Overview, ServiceSettings } from '../../src/lib/types.ts';

const guest = (change: Partial<Guest> = {}): Guest => ({
	vmid: 100, type: 'lxc', name: 'jellyfin', node: 'a', status: 'running', cpu: 0, cores: 1, mem: 1,
	maxMem: 2, disk: 10, maxDisk: 100, uptime: 1, tags: [], lock: null, autostart: null, ha: false, ...change
});
const overview = (change: Partial<Overview> = {}): Overview => ({
	clusterName: 'c', quorate: true, pools: [], poolErrors: [], storages: [], guests: [guest()],
	nodes: [{ name: 'a', online: true, cpu: 0, cores: 1, mem: 0, maxMem: 1, uptime: 1 }], ...change
});
const check = (o: Overview, settings?: Partial<ServiceSettings>) => {
	const full = { displayName: null, icon: null, link: null, favorite: false, mayBeOff: false, checkUrl: null, noBackup: false, ...settings };
	const services = o.guests.map((g) => toService(g, full));
	const items = assess(o, services, 85);
	return { items, services, text: headline(items, services.length) };
};
const pool = (used: number, metaUsed: number) => ({ node: 'a', vg: 'pve', name: 'data', size: 100, used, metaSize: 100, metaUsed });

describe('Wo gibt es Probleme?', () => {
	it('sagt „Alles läuft“ nur, wenn es stimmt', () => {
		expect(check(overview()).text).toBe('Alles läuft');
		expect(check(overview({ guests: [] })).text).toBe('Keine Dienste sichtbar');
	});
	it('meldet nur ausgefallene Dienste mit Autostart', () => {
		const stopped = (autostart: boolean | null) => overview({ guests: [guest({ status: 'stopped', autostart })] });
		expect(check(stopped(true)).items[0]).toMatchObject({ tone: 'bad', title: 'Jellyfin läuft nicht', quiet: { kind: 'mayBeOff', vmids: [100] } });
		expect(check(stopped(false)).items).toEqual([]);
		expect(check(stopped(null)).items).toEqual([]);
		expect(check(stopped(true), { mayBeOff: true }).items).toEqual([]);
	});
	it('meldet unbekannte Zustände', () => {
		expect(check(overview({ guests: [guest({ status: 'unknown' })] })).items).toHaveLength(1);
	});
	it('meldet volle Platten in zwei Stufen', () => {
		expect(check(overview({ guests: [guest({ disk: 89 })] })).items).toEqual([]);
		expect(check(overview({ guests: [guest({ disk: 90 })] })).items[0]?.tone).toBe('warn');
		expect(check(overview({ guests: [guest({ disk: 97 })] })).items[0]?.tone).toBe('bad');
	});
	it('prüft Daten und Metadaten des Thin-Pools', () => {
		expect(check(overview({ pools: [pool(84, 84)] })).items).toEqual([]);
		expect(check(overview({ pools: [pool(85, 1)] })).items[0]?.tone).toBe('warn');
		expect(check(overview({ pools: [pool(1, 86)] })).items[0]?.text).toContain('Metadaten');
		expect(check(overview({ pools: [pool(95, 1)] })).items[0]?.tone).toBe('bad');
	});
	it('meldet unlesbare Pools und fehlende Mehrheit', () => {
		expect(check(overview({ poolErrors: [{ node: 'a', detail: 'x' }] })).items).toHaveLength(1);
		expect(check(overview({ quorate: false })).items[0]?.id).toBe('quorum');
		expect(check(overview({ quorate: null })).items).toEqual([]);
	});
	it('fasst die Dienste eines ausgefallenen Hosts zusammen', () => {
		const o = overview({ guests: [guest({ status: 'unknown' }), guest({ vmid: 101, status: 'unknown' })] });
		o.nodes[0]!.online = false;
		const { items, text } = check(o);
		expect(items.map((item) => item.id)).toEqual(['node-a']);
		expect(items[0]?.text).toContain('2 Dienste');
		expect(text).toBe('Ein Problem gefunden');
	});
	it('spricht nur von Diensten, wenn es nur um Dienste geht', () => {
		expect(problemsText([201])).toBe('Ein Dienst mit Problemen');
		expect(problemsText([201, 201])).toBe('Ein Dienst mit Problemen');
		expect(problemsText([201, 202])).toBe('2 Dienste mit Problemen');
		expect(problemsText([201, null])).toBe('2 Probleme gefunden');
	});
	it('stellt Kaputtes nach oben', () => {
		const o = overview({ guests: [guest({ disk: 91 }), guest({ vmid: 101, status: 'stopped', autostart: true })] });
		expect(check(o).items.map((item) => item.tone)).toEqual(['bad', 'warn']);
	});
	it('meldet nicht, was der Nutzer selbst ausgeschaltet hat oder was gerade startet', () => {
		const stopped = guest({ status: 'stopped', autostart: true });
		const base = { isOwn: false, nodeOnline: true, busy: null, turnedOff: false };
		const items = (context: Partial<typeof base> | { busy: 'start' }) =>
			assess(overview({ guests: [stopped] }), [toService(stopped, undefined, { ...base, ...context })], 85);
		expect(items({})).toHaveLength(1);
		expect(items({ turnedOff: true })).toEqual([]);
		expect(items({ busy: 'start' })).toEqual([]);
	});
	it('behält abweichende Namen bei', () => {
		expect(toService(guest({ name: 'jellyfin-test' }), undefined)).toMatchObject({ title: 'jellyfin-test', icon: 'film' });
	});
});

describe('Demo-Fälle', () => {
	const run = async (scenario: DemoScenario) => check(await createDemoSource(() => scenario).overview()).text;
	it('zeigen, was ihr Name sagt', async () => {
		expect(await run('healthy')).toBe('Alles läuft');
		expect(await run('problems')).toBe('2 Probleme gefunden');
		expect(await run('node-offline')).toBe('Ein Problem gefunden');
		await expect(run('unreachable')).rejects.toThrow(/EHOSTUNREACH/);
	});
});
