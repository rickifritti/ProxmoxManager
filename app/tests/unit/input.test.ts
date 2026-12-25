import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/lib/server/config.ts';
import { openDatabase } from '../../src/lib/server/db/index.ts';
import { getAllServiceSettings, saveServiceSettings, setQuiet } from '../../src/lib/server/db/settings.ts';
import {
	parseQuiet,
	parseLink,
	parsePoolLimit,
	parseServiceSettings,
	parseVmid
} from '../../src/lib/server/services/input.ts';

const form = (values: Record<string, string>) => {
	const data = new FormData();
	for (const [key, value] of Object.entries(values)) data.set(key, value);
	return data;
};

describe('Eingaben', () => {
	it('nimmt als VMID nur Zahlen ab 100', () => {
		expect(parseVmid('104')).toBe(104);
		for (const raw of ['', '99', '0104', '1e3', '104; reboot', '-104', '104.5', '1234567890']) {
			expect(parseVmid(raw)).toBeUndefined();
		}
	});
	it('nimmt nur Webadressen als Link', () => {
		expect(parseLink('')).toEqual({ ok: true, value: null });
		expect(parseLink('192.168.1.20:8096')).toEqual({ ok: true, value: 'http://192.168.1.20:8096/' });
		expect(parseLink('nas:5000/x')).toEqual({ ok: true, value: 'http://nas:5000/x' });
		expect(parseLink('https://nas.lan/x')).toEqual({ ok: true, value: 'https://nas.lan/x' });
		for (const raw of ['javascript:alert(1)', 'JaVaScript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'http://a:b@nas/', 'http://']) {
			expect(parseLink(raw).ok, raw).toBe(false);
		}
	});
	it('prüft die Einstellungen eines Dienstes', () => {
		expect(parseServiceSettings(form({ displayName: ' Filme ', icon: 'film', favorite: 'on' }))).toEqual({
			ok: true,
			value: { displayName: 'Filme', icon: 'film', link: null, favorite: true, mayBeOff: false, checkUrl: null, noBackup: false }
		});
		expect(parseServiceSettings(form({ icon: 'constructor' })).ok).toBe(false);
		expect(parseServiceSettings(form({ displayName: 'x'.repeat(61) })).ok).toBe(false);
	});
	it('prüft den Grenzwert', () => {
		expect(parsePoolLimit(form({ poolLimit: '80' }))).toEqual({ ok: true, value: 80 });
		for (const raw of ['', '49', '96', '100', '8e1', 'abc']) {
			expect(parsePoolLimit(form({ poolLimit: raw })).ok, raw).toBe(false);
		}
	});
});

describe('Gewolltes nicht melden', () => {
	const read = (...pairs: [string, string][]) => {
		const form = new FormData();
		for (const [key, value] of pairs) form.append(key, value);
		return parseQuiet(form);
	};
	it('nimmt nur die beiden Einstellungen und echte Nummern', () => {
		expect(read(['quiet', 'noBackup'], ['vmid', '101'], ['vmid', '102'], ['on', '1'])).toEqual({ ok: true, value: { kind: 'noBackup', vmids: [101, 102], on: true } });
		expect(read(['quiet', 'mayBeOff'], ['vmid', '101'], ['on', '0'])).toMatchObject({ value: { on: false } });
		expect(read(['quiet', 'favorite'], ['vmid', '101']).ok).toBe(false);
		expect(read(['quiet', 'noBackup']).ok).toBe(false);
		expect(read(['quiet', 'noBackup'], ['vmid', '101'], ['vmid', 'x']).ok).toBe(false);
	});
	it('ändert nur diese eine Einstellung', () => {
		const db = openDatabase(':memory:');
		const mine = { displayName: 'Filme', icon: 'film', link: 'http://192.168.1.20/', favorite: true, mayBeOff: false, checkUrl: null, noBackup: false };
		saveServiceSettings(db, 101, mine);
		setQuiet(db, 101, 'noBackup', true);
		setQuiet(db, 102, 'mayBeOff', true);
		expect(getAllServiceSettings(db).get(101)).toEqual({ ...mine, noBackup: true });
		expect(getAllServiceSettings(db).get(102)).toMatchObject({ mayBeOff: true, noBackup: false, favorite: false });
		setQuiet(db, 101, 'noBackup', false);
		expect(getAllServiceSettings(db).get(101)).toEqual(mine);
	});
});

describe('Konfiguration', () => {
	const env = {
		PVE_URLS: 'https://10.0.0.1:8006, https://10.0.0.2:8006',
		PVE_TOKEN_ID: 'app@pve!read',
		PVE_TOKEN_SECRET: '12345678-1234-1234-1234-123456789abc',
		OWN_VMID: '150'
	};
	it('verlangt die eigene VMID, damit der Schutz nicht unbemerkt fehlt', () => {
		expect(loadConfig(env).ownVmid).toBe(150);
		expect(loadConfig({ ...env, OWN_VMID: 'keine' }).ownVmid).toBeNull();
		for (const OWN_VMID of ['', '0', 'abc', '15x']) {
			expect(() => loadConfig({ ...env, OWN_VMID })).toThrow(/OWN_VMID/);
		}
	});
	it('liest mehrere Hosts', () => {
		expect(loadConfig(env).proxmox?.urls.map((url) => url.host)).toEqual(['10.0.0.1:8006', '10.0.0.2:8006']);
	});
	it('fasst im Demo-Modus den Token nicht an', () => {
		expect(loadConfig({ ...env, DEMO: '1' }).proxmox).toBeNull();
	});
	it('verlangt https und nennt den Token nie in Fehlern', () => {
		expect(() => loadConfig({ ...env, PVE_URLS: 'http://10.0.0.1:8006' })).toThrow(/https/);
		expect(() => loadConfig({ ...env, PVE_TOKEN_SECRET: 'streng-geheim' })).toThrow(
			expect.objectContaining({ message: expect.not.stringContaining('streng-geheim') })
		);
	});
});
