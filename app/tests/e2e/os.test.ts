import { expect, test, type Page } from '@playwright/test';
import { chooseScenario, expectNoSidewaysScroll, login, watchConsole } from './helpers.ts';

watchConsole();

async function open(page: Page) {
	await login(page, 'problems');
	await chooseScenario(page, 'healthy');
	await page.goto('/updates');
	await page.getByRole('navigation', { name: 'Art der Updates' }).getByRole('link', { name: /OS/ }).click();
	await expect(page.getByRole('heading', { name: 'OS-Updates da' })).toBeVisible();
}

test('Reiter trennen Apps und OS', async ({ page }) => {
	await login(page, 'problems');
	await chooseScenario(page, 'healthy');
	await page.goto('/updates');
	await page.getByRole('checkbox', { name: /Mealie/ }).check();
	await expect(page.getByText('1 Update, 1 mit Snapshot')).toBeVisible();
	await page.getByRole('link', { name: 'OS · 4' }).click();
	await expect(page.getByRole('button', { name: 'Jetzt aktualisieren' })).toHaveCount(0);
	await expect(page.getByText('Debian 13 · 14 Pakete, davon 3 Sicherheitsupdates')).toBeVisible();
	await expect(page.getByText('Dabei sind auch Pakete aus anderen Quellen: grafana')).toBeVisible();
	await page.getByText('Unbekannt, ob es ein Update gibt').click();
	await expect(page.getByText('Nicht alle Paketquellen des Containers haben geantwortet.')).toBeVisible();
	await page.getByRole('button', { name: 'Alle auswählen' }).click();
	await expect(page.getByText('4 OS-Updates, 3 mit Snapshot, 1 mit Backup')).toBeVisible();
	await expectNoSidewaysScroll(page);
	await page.getByText(/^Hier gehen keine OS-Updates/).click();
	await expect(page.getByText('Das geht bisher nur mit Debian und Ubuntu.')).toBeVisible();
});

test('OS-Update eines Containers, danach zurückrollen', async ({ page }) => {
	test.setTimeout(90_000);
	await open(page);
	await page.getByRole('checkbox', { name: /Grafana/ }).check();
	await page.getByRole('button', { name: 'Jetzt aktualisieren' }).click();
	const result = page.getByRole('region', { name: 'Letzter Lauf' });
	await expect(result).toContainText('14 Pakete aktualisiert, Container neu gestartet', { timeout: 45_000 });
	await expect(page.getByRole('region', { name: 'Snapshots von Updates' })).toContainText('vor-os-update-');
	await expectNoSidewaysScroll(page);
	await result.getByRole('link', { name: /Grafana/ }).click();
	const panel = page.locator('#update');
	await expect(panel).toContainText('OS aktuell, Debian 13');
	await expect(panel).toContainText('OS-Update ·');
	await panel.getByRole('button', { name: /Zurückrollen/ }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Zurückrollen' }).click();
	await expect(panel).toContainText('Zurückgerollt', { timeout: 20_000 });
	await expect(panel).toContainText('OS-Updates sind da.');
});

test('Eigener Zeitplan für das OS', async ({ page }) => {
	test.setTimeout(90_000);
	await open(page);
	await page.goto('/zeitplaene');
	await page.getByRole('button', { name: 'Neuer Zeitplan' }).click();
	const form = page.getByRole('region', { name: 'Neuer Zeitplan' });
	await form.getByText('OS', { exact: true }).click();
	await form.getByText('Täglich').click();
	await form.getByLabel('Uhrzeit').fill('02:15');
	await form.getByLabel('Nur bestimmte Container').check();
	await expect(form.getByRole('checkbox', { name: /FreshRSS/ })).toHaveCount(0);
	await form.getByRole('checkbox', { name: /Mealie/ }).check();
	await form.getByText('Nichts', { exact: true }).click();
	await expect(form).toContainText('keinen Weg zurück');
	await form.getByRole('button', { name: 'Speichern' }).click();
	const entry = page.getByRole('list', { name: 'Zeitpläne' }).getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Jeden Tag, 02:15' }) });
	await expect(entry).toContainText('OS');
	await expect(entry).toContainText('Mealie');
	await expect(entry).toContainText('Ohne Sicherung');
	await entry.getByRole('button', { name: 'Jetzt ausführen' }).click();
	await expect(entry).toContainText('1 aktualisiert', { timeout: 60_000 });
	await expectNoSidewaysScroll(page);
	await page.goto('/');
	await page.getByRole('link', { name: /Geplante OS-Updates: 1 aktualisiert/ }).click();
	await expect(page.getByRole('region', { name: 'Letzter Lauf' })).toContainText('6 Pakete aktualisiert');
	await page.goto('/dienst/203');
	await expect(page.locator('#update')).toContainText('Ohne Sicherung aktualisiert.');
});
