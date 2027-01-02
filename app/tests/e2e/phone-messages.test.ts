import { generateKeyPairSync } from 'node:crypto';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { chooseScenario, expectNoSidewaysScroll, login, watchConsole } from './helpers.ts';

watchConsole();

const API = '/api/v1/notifications';
const phone = { token: 'c'.repeat(64), appId: 'de.rickifritti.proxmoxmanager', name: 'iPhone', key: Buffer.alloc(32, 1).toString('base64') };

async function signIn(request: APIRequestContext) {
	const { token } = await (await request.post('/api/v1/login', { data: { name: 'demo', password: 'demo' } })).json();
	return { authorization: `Bearer ${token}`, 'accept-language': 'de' };
}

/** Folded away at the end of the settings, because the app is still being developed */
async function openPhoneApp(page: Page) {
	await page.goto('/einstellungen');
	const app = page.locator('details', { hasText: 'iPhone-App' });
	await expect(app.getByLabel('Key ID')).toBeHidden();
	await app.locator('summary').click();
	return app;
}

test('Die App schaltet Nachrichten ein, stellt sie ein und bekommt Meldungen', async ({ page, request }) => {
	await login(page, 'healthy');
	const headers = await signIn(request);
	const view = async () => (await request.get(API, { headers })).json();
	expect(await view()).toMatchObject({ possible: true, on: false, ntfy: false, quiet: null });
	expect((await request.post(`${API}/test`, { headers, data: {} })).status()).toBe(409);
	expect((await request.post(`${API}/phone`, { headers, data: { ...phone, token: 'quatsch' } })).status()).toBe(400);
	expect((await request.post(`${API}/phone`, { headers, data: { ...phone, key: 'quatsch' } })).status()).toBe(400);
	expect((await request.post(`${API}/phone`, { headers, data: phone })).status()).toBe(200);
	expect((await request.post(`${API}/test`, { headers, data: {} })).status()).toBe(200);
	expect(await view()).toMatchObject({ on: true, log: [{ title: 'Testnachricht', error: null }] });

	const wrong = await request.post(API, { headers, data: { kinds: ['down'], quiet: { from: '22:00', to: '22:00' }, zone: 'Europe/Berlin' } });
	expect(wrong.status()).toBe(400);
	const change = { kinds: ['down', 'newVersion'], recovered: true, neutral: false, quiet: null, zone: 'Europe/Berlin' };
	expect((await request.post(API, { headers, data: change })).status()).toBe(200);
	const saved = await view();
	expect(saved.kinds.filter((kind: { on: boolean }) => kind.on).map((kind: { id: string }) => kind.id)).toEqual(['down', 'newVersion']);
	expect(saved).toMatchObject({ recovered: true, neutral: false });

	await chooseScenario(page, 'problems');
	await expect.poll(async () => JSON.stringify((await view()).log), { timeout: 15_000 }).toContain('Paperless läuft nicht');

	// ntfy is off, the page still shows the choice and what was sent. The phone is in the settings.
	await page.goto('/einstellungen/benachrichtigungen');
	await expect(page.getByRole('button', { name: 'Einschalten' })).toBeVisible();
	await expect(page.getByText('iPhone-App')).toHaveCount(0);
	await expect(page.getByRole('region', { name: 'Zuletzt verschickt' })).toContainText('Paperless läuft nicht');
	await expect(page.getByLabel(/^Backups/)).not.toBeChecked();
	await page.getByLabel(/^Backups/).check();
	await page.getByRole('button', { name: 'Speichern', exact: true }).click();
	await expect(page.getByText('Gespeichert.')).toBeVisible();
	expect((await view()).kinds.find((kind: { id: string }) => kind.id === 'backup').on).toBe(true);
	await expectNoSidewaysScroll(page);

	const app = await openPhoneApp(page);
	await expect(app).toContainText('Eingeschaltet: Heute');
	await app.getByRole('button', { name: /^Entfernen/ }).click();
	await expect(app).toContainText('Noch kein iPhone');
	expect((await view()).on).toBe(false);
});

test('Die Meldung zu ausgenutzten Lücken braucht die Profi-Ansicht auf dem Gerät', async ({ request }) => {
	const headers = await signIn(request);
	const exploited = async (query = '') => (await (await request.get(`${API}${query}`, { headers })).json()).kinds.find((kind: { id: string }) => kind.id === 'exploited');
	const save = async (kinds: string[], query = '') =>
		(await request.post(`${API}${query}`, { headers, data: { kinds, recovered: false, neutral: false, quiet: null, zone: 'Europe/Berlin' } })).status();
	expect(await exploited()).toMatchObject({ on: false, locked: true });
	expect(await save(['down', 'exploited'])).toBe(409);
	expect(await exploited('?expert=1')).toMatchObject({ on: false, locked: false });
	expect(await save(['down', 'exploited'], '?expert=1')).toBe(200);
	// Once on, other changes and switching it off work without it.
	expect(await exploited()).toMatchObject({ on: true, locked: false });
	expect(await save(['down', 'backup', 'exploited'])).toBe(200);
	expect(await save(['down'])).toBe(200);
	expect(await exploited()).toMatchObject({ on: false, locked: true });
});

test('Der Schlüssel von Apple lässt sich eintragen und entfernen, aber nicht mehr ansehen', async ({ page }) => {
	await login(page, 'healthy');
	const app = await openPhoneApp(page);
	await expectNoSidewaysScroll(page);
	await app.getByLabel(/^Inhalt der Datei/).fill('quatsch');
	await app.getByLabel('Key ID').fill('AB12CD34EF');
	await app.getByLabel('Team ID').fill('TEAM123456');
	await app.getByRole('button', { name: 'Schlüssel speichern' }).click();
	await expect(app.getByText('Das ist kein Schlüssel von Apple.')).toBeVisible();
	const key = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
	await app.getByLabel(/^Inhalt der Datei/).fill(key);
	await app.getByRole('button', { name: 'Schlüssel speichern' }).click();
	await expect(app.getByText('Schlüssel AB12CD34EF ist eingetragen.')).toBeVisible();
	expect(await (await page.request.get('/einstellungen')).text()).not.toContain(key.split('\n')[1]);
	page.once('dialog', (dialog) => dialog.accept());
	await app.getByRole('button', { name: /^Schlüssel entfernen/ }).click();
	await expect(app.getByRole('heading', { name: 'Eigener Schlüssel von Apple' })).toBeVisible();
});

test('Abmelden beendet die Nachrichten', async ({ request }) => {
	const [first, second] = [await signIn(request), await signIn(request)];
	await request.post(`${API}/phone`, { headers: first, data: phone });
	expect(await (await request.get(API, { headers: first })).json()).toMatchObject({ on: true });
	expect(await (await request.get(API, { headers: second })).json()).toMatchObject({ on: false });
	await request.post('/api/v1/logout', { headers: first, data: {} });
	expect((await request.post(`${API}/test`, { headers: second, data: {} })).status()).toBe(409);
});
