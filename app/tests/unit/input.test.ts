import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/lib/server/config.ts';
import {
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
