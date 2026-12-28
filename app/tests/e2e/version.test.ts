import { expect, test } from '@playwright/test';
import { chooseScenario, expectNoSidewaysScroll, login, watchConsole } from './helpers.ts';

watchConsole();

test('Banner, „Später“ und Einstellungen', async ({ page }) => {
	await login(page, 'problems');
	await chooseScenario(page, 'healthy');
	const banner = page.getByRole('region', { name: 'Neue Version' });
	await expect(banner).toContainText('ProxmoxManager 1.1.0 ist verfügbar');
	await expect(banner).toContainText('Danach auch die Update Agents aktualisieren');
	await expectNoSidewaysScroll(page);
	await banner.getByRole('button', { name: 'Später' }).click();
	await expect(banner).toHaveCount(0);

	await page.goto('/einstellungen');
	const own = page.getByRole('region', { name: 'ProxmoxManager' });
	await expect(own).toContainText('Version 1.0.0');
	await own.getByRole('button', { name: 'Jetzt prüfen' }).click();
	await expect(own).toContainText('1.1.0 ist verfügbar');
	await expectNoSidewaysScroll(page);
	await own.getByRole('button', { name: 'Update ansehen' }).click();
	const dialog = page.getByRole('dialog');
	await expect(dialog.getByRole('region', { name: 'Änderungen' })).toContainText('Findet Container auch über ihre IP.');
	// Only the version that brings it is marked.
	await expect(dialog.getByRole('heading', { name: /Neuer Update Agent/ })).toHaveText(/^1\.1\.0/);
	await expect(dialog).toContainText('Danach ist noch ein Schritt nötig');
	await dialog.getByRole('button', { name: 'Schließen' }).click();
	await expect(dialog).toHaveCount(0);
});

test('Update durchführen', async ({ page, context, baseURL }) => {
	await login(page, 'problems');
	await chooseScenario(page, 'healthy');
	const refused = await context.request.post('/version', { headers: { origin: baseURL! }, form: { action: 'start' } });
	expect(refused.status()).toBe(403);
	await page.getByRole('button', { name: 'Update durchführen' }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('button', { name: 'Jetzt aktualisieren' }).click();
	await expect(dialog.locator('[aria-current=step]')).toContainText('Herunterladen');
	// Closing it by accident would hide what is going on.
	await page.keyboard.press('Escape');
	await expect(dialog).toBeVisible();

	// As if the app were restarting
	await page.route('**/version', (route) => route.abort());
	await expect(dialog).toContainText('Die App startet neu und ist gleich wieder erreichbar.');
	await expect(dialog.locator('[aria-current=step]')).toContainText('Neustart');
	await page.unroute('**/version');
	await expect(dialog).toContainText('Fertig, Version 1.1.0 läuft', { timeout: 20_000 });
	await dialog.getByRole('link', { name: 'Befehle anzeigen' }).click();
	await expect(page).toHaveURL(/\/einstellungen\/update-agent$/);
	await page.goto('/');
	await expect(page.getByRole('region', { name: 'Neue Version' })).toHaveCount(0);
	await page.goto('/einstellungen');
	await expect(page.getByRole('region', { name: 'ProxmoxManager' })).toContainText('Version 1.1.0');
	await chooseScenario(page, 'problems');
});

test('Beta-Versionen einschalten, installieren und wieder ausschalten', async ({ page }) => {
	await login(page, 'problems');
	await page.goto('/einstellungen');
	const own = page.getByRole('region', { name: 'ProxmoxManager' });
	const beta = own.getByRole('checkbox', { name: 'Beta-Versionen erhalten' });
	const dialog = page.getByRole('dialog');
	const brand = page.getByRole('banner').getByRole('link', { name: /^ProxmoxManager/ });
	await expect(beta).not.toBeChecked();
	await beta.click();
	await expect(dialog).toContainText('Zurück auf eine ältere Version geht es nicht per Klick.');
	await dialog.getByRole('button', { name: 'Abbrechen' }).click();
	await expect(beta).not.toBeChecked();
	await expect(own).not.toContainText('beta');

	await beta.click();
	await dialog.getByRole('button', { name: 'Einschalten' }).click();
	await expect(beta).toBeChecked();
	await expect(own).toContainText('1.2.0-beta.1 ist verfügbar');
	await expect(brand).toHaveText('ProxmoxManager');
	await own.getByRole('button', { name: 'Update ansehen' }).click();
	await dialog.getByRole('button', { name: 'Jetzt aktualisieren' }).click();
	await expect(dialog).toContainText('Fertig, Version 1.2.0-beta.1 läuft', { timeout: 20_000 });
	await page.goto('/einstellungen');
	await expect(own).toContainText('Version 1.2.0-beta.1');
	await expect(brand).toHaveText('ProxmoxManager Beta');
	await expectNoSidewaysScroll(page);

	// The beta stays, and the page says so.
	await beta.click();
	await expect(beta).not.toBeChecked();
	await expect(own).toContainText('1.2.0-beta.1 bleibt installiert, bis eine neuere normale Version erscheint');
	await expect(brand).toHaveText('ProxmoxManager Beta');
});
