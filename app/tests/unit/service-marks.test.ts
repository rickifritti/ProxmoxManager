import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { guessApp } from '../../src/lib/server/services/known-apps.ts';
import { toService } from '../../src/lib/server/services/health.ts';
import { logoColors } from '../../src/lib/service-marks.ts';
import type { Guest, ServiceSettings } from '../../src/lib/types.ts';

const read = (file: string) => readFileSync(resolve(file), 'utf8');
const sprite = read('src/lib/assets/logos.svg');
const guest = (name: string): Guest => ({
	vmid: 100, type: 'lxc', name, node: 'a', status: 'running', cpu: 0, cores: 1, mem: 1,
	maxMem: 2, disk: 10, maxDisk: 100, uptime: 1, tags: [], lock: null, autostart: null, ha: false
});
const settings: ServiceSettings = { displayName: null, icon: null, link: null, favorite: false, mayBeOff: false, checkUrl: null, noBackup: false };

describe('Logos der Dienste', () => {
	it('zu jeder Farbe gehört ein Logo und umgekehrt', () => {
		const names = [...sprite.matchAll(/<symbol id="([a-z0-9]+)" viewBox="0 0 24 24">/g)].map(([, name]) => name);
		expect(names.sort()).toEqual(Object.keys(logoColors).sort());
	});
	it('die Datei enthält nur Formen', () => {
		const tags = new Set([...sprite.matchAll(/<([a-z]\w*)/gi)].map(([, tag]) => tag));
		expect([...tags].sort()).toEqual(['g', 'path', 'svg', 'symbol']);
	});
	it.each(['src/lib/assets/logos.svg', '../README.md', '../README.de.md'])('%s nennt, von wem Forgejo und Jellyfin sind', (file) => {
		expect(read(file)).toMatch(/Caesar Schinas[\s\S]*Jellyfin[\s\S]*CC BY-SA 4\.0/);
	});
	it('erkennt Apps am Anfang des Namens', () => {
		expect(guessApp('paperless-ngx', 'lxc')).toEqual({ title: 'Paperless', icon: 'file', logo: 'paperlessngx' });
		expect(guessApp('immich-test', 'lxc')).toEqual({ title: 'immich-test', icon: 'image', logo: 'immich' });
		expect(guessApp('navidrome', 'lxc')).toMatchObject({ icon: 'music', logo: null });
		expect(guessApp('irgendwas', 'qemu')).toEqual({ title: 'irgendwas', icon: 'monitor', logo: null });
	});
	it('ein selbst gewähltes Zeichen ersetzt das Logo', () => {
		expect(toService(guest('jellyfin'), settings).logo).toBe('jellyfin');
		expect(toService(guest('jellyfin'), { ...settings, icon: 'home' })).toMatchObject({ icon: 'home', logo: null });
	});
});

describe('App-Symbol', () => {
	it('alle Adressen führen zu einer Datei und haben dieselbe Version', () => {
		const icons = [...`${read('src/app.html')}${read('static/manifest.webmanifest')}`.matchAll(/\/((?:apple-touch-)?icon[^"?]*)\?v=(\d+)"/g)];
		expect(icons.map(([, file]) => file).sort()).toEqual(['apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-512.png', 'icon.svg']);
		expect(icons.filter(([, file]) => !existsSync(resolve('static', file!)))).toEqual([]);
		expect(new Set(icons.map(([, , version]) => version)).size).toBe(1);
	});
});
