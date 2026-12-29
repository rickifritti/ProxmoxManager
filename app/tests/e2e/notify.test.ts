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
