import { expect, test } from '@playwright/test';
import { chooseScenario, expectNoSidewaysScroll, login, watchConsole } from './helpers.ts';

watchConsole();
const PAGE = '/einstellungen/benachrichtigungen';

test('Einrichten, testen, Meldungen ansehen und wieder ausschalten', async ({ page }) => {
	await login(page, 'healthy');
	await page.goto('/einstellungen');
	await page.getByRole('link', { name: /Benachrichtigungen Aus/ }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Benachrichtigungen' })).toBeVisible();
	await expectNoSidewaysScroll(page);
	await page.getByRole('button', { name: 'Einschalten' }).click();

	const topic = page.getByRole('region', { name: 'Thema' });
	await expect(topic).toHaveText(/^pm-[a-z2-9]{24}$/);
	await expect(page.getByText('Erst danach verschickt ProxmoxManager Meldungen.')).toBeVisible();
	await page.getByRole('button', { name: 'Testnachricht senden' }).click();
	const log = page.getByRole('region', { name: 'Zuletzt verschickt' });
	await expect(log).toContainText('Testnachricht');
	await expectNoSidewaysScroll(page);

	await chooseScenario(page, 'problems');
	await expect(async () => {
		await page.goto(PAGE);
		await expect(log).toContainText('4 Probleme gefunden', { timeout: 1_000 });
	}).toPass();
	await expect(log).toContainText('Paperless läuft nicht');
	await expect(log).toContainText('Immich: Backup fehlgeschlagen');

	// A new version of the app itself is only reported if wanted.
	await expect(log).not.toContainText('ProxmoxManager 1.1.0');
	await page.getByLabel(/^Neue Version von ProxmoxManager/).check();
	await page.getByRole('button', { name: 'Speichern' }).click();
	// Leaving the page too early would cancel the request.
	await expect(page.getByText('Gespeichert.')).toBeVisible();
	await expect(async () => {
		await page.goto(PAGE);
		await expect(log).toContainText('ProxmoxManager 1.1.0 ist verfügbar', { timeout: 1_000 });
	}).toPass();

	const old = await topic.textContent();
	page.once('dialog', (dialog) => dialog.accept());
	await page.getByRole('button', { name: /Neues Thema/ }).click();
	await expect(topic).not.toHaveText(old!);
	await page.getByRole('button', { name: 'Ausschalten' }).click();
	await expect(page.getByRole('button', { name: 'Einschalten' })).toBeVisible();
});

test('Ausgenutzte Lücken meldet die App nur mit der Profi-Ansicht', async ({ page, request }) => {
	await login(page, 'healthy');
	await page.goto(PAGE);
	await page.getByRole('button', { name: 'Einschalten' }).click();
	const exploited = page.getByLabel(/^Ausgenutzte Sicherheitslücken \(nur mit Profi-Ansicht\)/);
	await expect(exploited).toBeDisabled();
	await expect(exploited).not.toBeChecked();

	// The app for the iPhone has no expert view.
	const { token } = await (await request.post('/api/v1/login', { data: { name: 'demo', password: 'demo' } })).json();
	const headers = { authorization: `Bearer ${token}`, 'accept-language': 'de' };
	const inApp = async () => (await (await request.get('/api/v1/notifications', { headers })).json()).kinds.find((kind: { id: string }) => kind.id === 'exploited');
	const save = (kinds: string[]) => request.post('/api/v1/notifications', { headers, data: { kinds, recovered: false, neutral: false, quiet: null, zone: 'Europe/Berlin' } });
	expect(await inApp()).toMatchObject({ on: false, locked: true });
	const refused = await save(['down', 'exploited']);
	expect(refused.status()).toBe(409);
	expect(await refused.text()).toContain('Profi-Ansicht');

	const expert = page.getByLabel(/^Profi-Ansicht/);
	await page.goto('/einstellungen');
	await expert.check();
	await expect.poll(async () => (await page.context().cookies()).find(({ name }) => name === 'expert')?.value).toBe('1');
	await page.goto(PAGE);
	await exploited.check();
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText('Gespeichert.')).toBeVisible();
	await expectNoSidewaysScroll(page);
	expect(await inApp()).toMatchObject({ on: true, locked: false });
	// It is on already, so the app may save it along with the rest.
	expect((await save(['down', 'exploited'])).status()).toBe(200);

	await page.getByRole('button', { name: 'Testnachricht senden' }).click();
	const log = page.getByRole('region', { name: 'Zuletzt verschickt' });
	await expect(async () => {
		await page.goto(PAGE);
		await expect(log).toContainText('CVE-2025-32463 wird schon ausgenutzt', { timeout: 1_000 });
	}).toPass();

	await page.goto('/einstellungen');
	await expect(page.getByText('kommt auch kein Push zu ausgenutzten Sicherheitslücken mehr')).toBeVisible();
	await expert.uncheck();
	await expect(page.getByText('kommt auch kein Push zu ausgenutzten Sicherheitslücken mehr')).toHaveCount(0);
	expect(await inApp()).toMatchObject({ on: false, locked: true });
	await page.goto(PAGE);
	await expect(exploited).toBeDisabled();
	await page.getByRole('button', { name: 'Ausschalten' }).click();
	await expect(page.getByRole('button', { name: 'Einschalten' })).toBeVisible();
});

test('Auswahl, Ruhezeit und Server bleiben gespeichert', async ({ page }) => {
	await login(page, 'healthy');
	await page.goto(PAGE);
	await page.getByRole('button', { name: 'Einschalten' }).click();
	await page.getByLabel(/^Neue Updates/).check();
	await page.getByLabel(/^Speicher/).uncheck();
	await page.getByLabel(/^Nachts keine Nachrichten/).check();
	await page.getByLabel('Von', { exact: true }).fill('23:00');
	await page.getByText('Eigener ntfy-Server').click();
	await page.getByLabel('Adresse des ntfy-Servers').fill('quatsch');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText('Der Server muss so aussehen')).toBeVisible();
	await page.getByLabel('Adresse des ntfy-Servers').fill('https://ntfy.example.org');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText('Gespeichert.')).toBeVisible();
	await page.reload();
	await expect(page.getByLabel(/^Neue Updates/)).toBeChecked();
	await expect(page.getByLabel(/^Speicher/)).not.toBeChecked();
	await expect(page.getByLabel('Von', { exact: true })).toHaveValue('23:00');
	await expect(page.getByText('Als Server trägst du https://ntfy.example.org ein.')).toBeVisible();
	await expectNoSidewaysScroll(page);
});
