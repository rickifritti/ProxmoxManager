import { request as startRequest } from 'node:http';
import { expect, test, type APIRequestContext } from '@playwright/test';

// No browser here: this is what the app for the iPhone does.
const V1 = '/api/v1';

async function signIn(request: APIRequestContext) {
	const answer = await request.post(`${V1}/login`, { data: { name: 'demo', password: 'demo' } });
	expect(answer.status()).toBe(200);
	const { needsCode, token } = await answer.json();
	expect(needsCode).toBe(false);
	return { authorization: `Bearer ${token}` };
}

test('nennt sich ohne Anmeldung, aber nicht die Version', async ({ request }) => {
	const info = await (await request.get(`${V1}/info`)).json();
	expect(info).toEqual({ app: 'proxmoxmanager', api: 1, ca: null, demo: { name: 'demo', password: 'demo' } });
});

test('ohne Token gibt es nichts, auch keine Umleitung', async ({ request }) => {
	for (const path of ['home', 'services/104', 'services/104/log', 'updates', 'schedules', 'backups', 'storage', 'gibtsnicht']) {
		const answer = await request.get(`${V1}/${path}`, { maxRedirects: 0 });
		expect([path, answer.status()]).toEqual([path, 401]);
		expect(await answer.json()).toMatchObject({ reason: 'signed-out' });
	}
	const power = await request.post(`${V1}/services/104/power`, { data: { action: 'reboot' } });
	expect(power.status()).toBe(401);
	const wrong = await request.get(`${V1}/home`, { headers: { authorization: `Bearer ${'x'.repeat(43)}` } });
	expect(wrong.status()).toBe(401);
});

test('die Anmeldung im Browser zählt hier nicht', async ({ page }) => {
	await page.goto('/login');
	await page.getByLabel('Name').fill('demo');
	await page.getByLabel('Passwort').fill('demo');
	await page.getByRole('button', { name: 'Anmelden' }).click();
	await expect(page.getByLabel('Demo')).toBeVisible();
	expect((await page.request.get(`${V1}/home`)).status()).toBe(401);
	expect((await page.request.post(`${V1}/services/104/power`, { data: { action: 'reboot' } })).status()).toBe(401);
	// The same address, written differently
	expect((await page.request.get('/%61pi/v1/home', { maxRedirects: 0 })).status()).toBe(401);
	expect((await page.request.post('/%61pi/v1/services/104/power', { data: { action: 'reboot' }, maxRedirects: 0 })).status()).toBe(401);
});

test('unbekannte Adressen bekommen JSON statt einer Seite', async ({ request }) => {
	const headers = { ...(await signIn(request)), accept: 'text/html', 'accept-language': 'de' };
	for (const path of ['gibtsnicht', 'services/abc', 'login/x']) {
		const answer = await request.get(`${V1}/${path}`, { headers });
		expect([path, answer.status()]).toEqual([path, 404]);
		expect(await answer.json()).toEqual({ message: 'Diese Adresse gibt es nicht.' });
	}
	expect((await request.post(`${V1}/gibtsnicht`, { headers, data: {} })).status()).toBe(404);
	const broken = await request.get(`${V1}/%ff`);
	expect(broken.status()).toBe(400);
	expect(await broken.json()).toMatchObject({ message: expect.any(String) });
});

test('lehnt zu große Anfragen ab, mit und ohne Längenangabe', async ({ request, baseURL }) => {
	const headers = { 'content-type': 'application/json', 'accept-language': 'de' };
	const login = (size: number) => JSON.stringify({ name: 'demo', password: 'x'.repeat(size) });
	const tooLarge = await request.post(`${V1}/login`, { headers, data: login(520 * 1024) });
	expect(tooLarge.status()).toBe(413);
	expect(await tooLarge.json()).toEqual({ message: 'Die Anfrage ist zu groß.' });
	const chunked = (size: number) =>
		new Promise<number | undefined>((resolve, reject) => {
			const sent = startRequest(`${baseURL}${V1}/login`, { method: 'POST', headers }, (answer) => {
				answer.resume();
				resolve(answer.statusCode);
			});
			sent.on('error', reject);
			// Without a length, Node sends it in chunks.
			const text = login(size);
			for (let at = 0; at < text.length; at += 64 * 1024) sent.write(text.slice(at, at + 64 * 1024));
			sent.end();
		});
	expect(await chunked(520 * 1024)).toBe(413);
	// Still below the limit: read, but the password is too long.
	expect(await chunked(500 * 1024)).toBe(400);
	expect((await request.post(`${V1}/login`, { headers, data: login(500 * 1024) })).status()).toBe(400);
});

test('lehnt Formulare ab, wie sie eine fremde Seite schicken könnte', async ({ request, baseURL }) => {
	const headers = { ...(await signIn(request)), origin: baseURL! };
	const answer = await request.post(`${V1}/services/104/power`, { headers, form: { action: 'reboot' } });
	expect(answer.status()).toBe(415);
});

test('liefert alle Seiten in der gewünschten Sprache', async ({ request }) => {
	const headers = await signIn(request);
	const get = async (path: string, language = 'de') => (await request.get(`${V1}/${path}`, { headers: { ...headers, 'accept-language': language } })).json();
	const home = await get('home');
	expect(home).toMatchObject({ userName: 'demo', home: { ok: true } });
	expect(home.home.value.services.length).toBeGreaterThan(5);
	expect((await get('home', 'en')).home.value.headline).not.toBe(home.home.value.headline);
	expect(await get('services/104')).toMatchObject({ ok: true, value: { service: { vmid: 104 }, range: 'day', noUpdate: {} } });
	expect(await get('services/104?range=hour')).toMatchObject({ value: { range: 'hour' } });
	expect(await get('updates')).toMatchObject({ ok: true, value: { run: null } });
	expect(await get('backups')).toMatchObject({ ok: true, value: { backupDays: expect.any(Number) } });
	expect(await get('storage')).toMatchObject({ ok: true, value: { forecasts: {} } });
	expect((await request.get(`${V1}/services/999`, { headers })).status()).toBe(404);
});

test('nennt Lücken nur mit der Profi-Ansicht', async ({ request }) => {
	const headers = { ...(await signIn(request)), 'accept-language': 'de' };
	const get = async (path: string) => (await (await request.get(`${V1}/${path}`, { headers })).json()).value;
	const plain = await get('updates');
	expect(plain).not.toHaveProperty('security');
	expect(plain.hosts.every((host: { security: unknown }) => host.security === null)).toBe(true);
	expect(await get('services/104')).not.toHaveProperty('security');

	type Security = { state: string; exploited: number };
	const all = (list: Record<string, Security>) => Object.values(list);
	await expect.poll(async () => {
		const { app, os } = (await get('updates?expert=1')).security;
		return [app, os].every((list) => all(list).length > 0 && all(list).every(({ state }) => state !== 'checking'));
	}, { timeout: 20_000 }).toBe(true);
	const { security, hosts } = await get('updates?expert=1');
	expect(hosts.some((host: { security: unknown }) => host.security !== null)).toBe(true);
	const [vmid, worst] = Object.entries(security.os as Record<string, Security>).find(([, { exploited }]) => exploited > 0)!;
	expect(worst).toMatchObject({ state: 'ready', text: expect.stringMatching(/^Schließt \d+ Lücken, höchster Score /), exploitedText: '1 wird schon ausgenutzt' });
	const holes = (worst as unknown as { changes: { holes: object[] }[] }).changes.flatMap((change) => change.holes);
	expect(holes).toContainEqual({ id: 'CVE-2025-32463', url: expect.stringContaining('CVE-2025-32463'), exploited: true, score: expect.stringMatching(/^\d,\d$/), label: 'Hoch', level: 'warn' });
	expect((await get(`services/${vmid}?expert=1`)).security.os).toEqual(worst);
});

test('hartes Stoppen und Zurückrollen brauchen eine Bestätigung', async ({ request }) => {
	const headers = await signIn(request);
	const post = (path: string, data: object) => request.post(`${V1}/services/${path}`, { headers, data });
	expect((await post('104/power', { action: 'stop' })).status()).toBe(400);
	expect((await post('104/power', { action: 'stop', confirmed: 'ja' })).status()).toBe(400);
	expect((await post('104/power', { action: 'zerlegen' })).status()).toBe(400);
	expect((await post('104/rollback', { job: '0123456789abcdef' })).status()).toBe(400);
	// The app runs in this one.
	expect((await post('100/power', { action: 'reboot' })).status()).toBe(409);
});

test('steuert einen Dienst und merkt sich Favoriten', async ({ request }) => {
	const headers = await signIn(request);
	const service = async (vmid: number) => {
		const { home } = await (await request.get(`${V1}/home`, { headers })).json();
		return home.value.services.find((entry: { vmid: number }) => entry.vmid === vmid);
	};
	const { favorite } = await service(104);
	expect((await request.post(`${V1}/services/104/favorite`, { headers, data: { favorite: !favorite } })).status()).toBe(200);
	expect((await service(104)).favorite).toBe(!favorite);
	expect((await request.post(`${V1}/services/104/power`, { headers, data: { action: 'reboot' } })).status()).toBe(200);
	expect((await service(104)).busy).toBe('reboot');
	await expect.poll(async () => (await service(104)).busy, { timeout: 20_000 }).toBeNull();
});

test('aktualisiert mehrere Dienste und zeigt Schritte und Protokoll', async ({ request }) => {
	const headers = await signIn(request);
	const updates = async () => (await (await request.get(`${V1}/updates`, { headers })).json()).value;
	type Entry = { vmid: number; update: { state: string } | null };
	await expect.poll(async () => (await updates()).services.some((entry: Entry) => entry.update?.state === 'available'), { timeout: 15_000 }).toBe(true);
	const { services, choices } = await updates();
	const pick = services.find((entry: Entry) => entry.update?.state === 'available' && choices[entry.vmid].blocked === null);
	const none = await request.post(`${V1}/updates`, { headers, data: { kind: 'app', onError: 'continue', picks: [] } });
	expect(none.status()).toBe(400);
	const start = await request.post(`${V1}/updates`, { headers, data: { kind: 'app', onError: 'continue', picks: [{ vmid: pick.vmid, backup: choices[pick.vmid].standard }] } });
	expect(await start.json()).toEqual({});
	await expect.poll(async () => (await updates()).run?.endedAt ?? null, { timeout: 25_000 }).not.toBeNull();
	const page = await (await request.get(`${V1}/services/${pick.vmid}`, { headers })).json();
	const [job] = page.value.update.jobs;
	expect(job.steps.length).toBeGreaterThan(2);
	const log = await (await request.get(`${V1}/services/${pick.vmid}/jobs/${job.id}?from=0`, { headers })).json();
	expect(log).toMatchObject({ running: false });
	expect(log.text.length).toBeGreaterThan(0);
	expect((await request.post(`${V1}/updates/dismiss`, { headers, data: {} })).status()).toBe(200);
});

test('nach dem Abmelden ist das Token wertlos', async ({ request }) => {
	const headers = await signIn(request);
	expect((await request.post(`${V1}/used`, { headers, data: {} })).status()).toBe(200);
	expect((await request.post(`${V1}/logout`, { headers, data: {} })).status()).toBe(200);
	expect((await request.get(`${V1}/home`, { headers })).status()).toBe(401);
});

test('sperrt nach fünf falschen Passwörtern', async ({ request }) => {
	const attempt = async () => (await request.post(`${V1}/login`, { data: { name: 'demo', password: 'falsch' } })).status();
	for (let count = 0; count < 5; count++) expect(await attempt()).toBe(401);
	expect(await attempt()).toBe(429);
});
