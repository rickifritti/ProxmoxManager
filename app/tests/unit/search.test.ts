import { describe, expect, it } from 'vitest';
import { buildEntries, search } from '../../src/lib/search.ts';
import { createDemoSource } from '../../src/lib/server/proxmox/demo.ts';
import { toService } from '../../src/lib/server/services/health.ts';
import { lockText, taskName } from '../../src/lib/tasks.ts';

const services = (await createDemoSource(() => 'healthy').overview()).guests.map((guest) =>
	toService(guest, undefined, { isOwn: guest.vmid === 100, nodeOnline: true, busy: null, turnedOff: false })
);
const find = (query: string) => search(buildEntries(services), query).map((entry) => entry.label);

describe('Suche', () => {
	it('findet Aktionen mit Wortanfängen', () => {
		expect(find('jelly neu')[0]).toBe('Jellyfin neu starten');
		expect(find('jelly restart')[0]).toBe('Jellyfin neu starten');
		expect(find('neu jelly')[0]).toBe('Jellyfin neu starten');
	});
	it('zeigt den Dienst vor seinen Aktionen', () => {
		expect(find('jelly')[0]).toBe('Jellyfin');
		expect(find('104')[0]).toBe('Jellyfin');
	});
	it('bietet nur an, was gerade geht', () => {
		expect(find('jelly starten')).not.toContain('Jellyfin starten');
		expect(find('test starten')).toEqual(['testcontainer starten']);
		// Under the name it has in Proxmox too, typed in full with its hyphen.
		for (const name of ['undryx', 'undryx-server']) expect(find(name)).toEqual(['Undryx Server']);
	});
	it('zeigt den eigenen Container auch mit seinem alten Namen als Undryx Server', async () => {
		const own = (await createDemoSource(() => 'healthy').overview()).guests.find(({ vmid }) => vmid === 100)!;
		const title = (name: string, isOwn = true) => toService({ ...own, name }, undefined, { isOwn, nodeOnline: true, busy: null, turnedOff: false }).title;
		expect([title('undryx-server'), title('proxmoxmanager')]).toEqual(['Undryx Server', 'Undryx Server']);
		expect(title('mein-server')).not.toBe('Undryx Server');
	});
	it('kommt mit Umlauten und Unsinn zurecht', () => {
		expect(find('übers')).toEqual(['Übersicht']);
		expect(find('uebers')).toEqual(['Übersicht']);
		expect(find('gibtsnicht')).toEqual([]);
	});
	it('findet das Konto auch über das, was man dort macht', () => {
		for (const query of ['abmelden', 'passwort', '2fa', 'konto']) expect(find(query)[0]).toBe('Konto');
	});
	it('zeigt ohne Eingabe keine Aktionen', () => {
		expect(find('')).not.toContain('Jellyfin neu starten');
	});
});

describe('Aufgabennamen', () => {
	it('sind verständlich, Unbekanntes bleibt lesbar', () => {
		expect(taskName('vzdump')).toBe('Backup');
		expect(taskName('qmreboot')).toBe('Neustart');
		expect(taskName('hashutdown')).toBe('Herunterfahren');
		expect(taskName('etwasneues')).toBe('etwasneues');
		expect(lockText('backup')).toContain('Backup');
		expect(lockText('mounted')).toContain('mounted');
	});
});
