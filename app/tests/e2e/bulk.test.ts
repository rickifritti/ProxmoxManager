import { expect, test, type Page } from '@playwright/test';
import { chooseScenario, expectNoSidewaysScroll, login, watchConsole } from './helpers.ts';

watchConsole();

async function open(page: Page) {
	await login(page, 'problems');
	await chooseScenario(page, 'healthy');
	await page.goto('/updates');
	await expect(page.getByRole('checkbox', { name: /Mealie/ })).toBeVisible();
}
const start = (page: Page) => page.getByRole('button', { name: 'Jetzt aktualisieren' });
const backup = (page: Page, title: string) => page.getByRole('combobox', { name: `${title} vorher sichern` });

test('Auswahl, Optionen und Zusammenfassung vor dem Start', async ({ page }) => {
	await open(page);
	await expect(start(page)).toHaveCount(0);
	await page.getByRole('button', { name: 'Alle auswählen' }).click();
	const summary = page.getByRole('status').filter({ hasText: 'Updates' });
	await expect(summary).toHaveText('5 Updates, 4 mit Snapshot, 1 mit Backup');
	await expect(backup(page, 'Immich')).toHaveValue('backup');
	await expect(backup(page, 'Immich').locator('option[value=snapshot]')).toBeDisabled();
	await expect(page.getByText('/mnt/fotos')).toBeVisible();
	await page.getByText('Optionen für diesen Lauf').click();
	const all = page.getByRole('group', { name: 'Alle vorher sichern' });
	await expect(all.getByRole('radio', { name: 'Wie beim Dienst' })).toBeChecked();
	await all.getByText('Nichts', { exact: true }).click();
	await expect(summary).toHaveText('5 Updates, 5 ohne Sicherung');
	await all.getByText('Snapshot', { exact: true }).click();
	await expect(summary).toHaveText('5 Updates, 4 mit Snapshot, 1 mit Backup');
	await expectNoSidewaysScroll(page);
	await backup(page, 'Mealie').selectOption('none');
	await expect(summary).toHaveText('5 Updates, 3 mit Snapshot, 1 mit Backup, 1 ohne Sicherung');
	await expect(all.getByRole('radio', { name: 'Snapshot' })).not.toBeChecked();
	await all.getByText('Wie beim Dienst').click();
	await expect(summary).toHaveText('5 Updates, 4 mit Snapshot, 1 mit Backup');
	await page.getByRole('button', { name: 'Auswahl aufheben' }).click();
	await expect(start(page)).toHaveCount(0);
});

test('Lauf mit Erfolg, Fehler, Eingabe und Bind-Mount', async ({ page }) => {
	test.setTimeout(120_000);
	await open(page);
	for (const name of [/Mealie/, /Grafana/, /Nginx Proxy Manager/, /Jellyfin/]) await page.getByRole('checkbox', { name }).check();
	await expect(page.getByText('4 Updates, 3 mit Snapshot, 1 mit Backup')).toBeVisible();
	await start(page).click();
	const run = page.getByRole('region', { name: 'Laufende Updates' });
	await expect(run).toContainText('von 4 erledigt');
	await expect(run.getByRole('listitem').filter({ hasText: 'Funktionscheck' })).not.toHaveCount(0);
	await expect(run.locator('[aria-current=step]')).toContainText('Update', { timeout: 15_000 });
	await expect(run.getByRole('progressbar')).not.toHaveAttribute('aria-valuenow', '0');
	await expect(start(page)).toHaveCount(0);
	// The run does not depend on the open page.
	await page.goto('/');
	await page.goto('/updates');
	const result = page.getByRole('region', { name: 'Letzter Lauf' });
	await expect(result).toContainText('2 aktualisiert, 1 manuell zu aktualisieren, 1 fehlgeschlagen', { timeout: 90_000 });
	await expect(result).toContainText('Von 3.6.1 auf 3.8.0');
	await expectNoSidewaysScroll(page);
	await expect(page.getByRole('region', { name: 'Snapshots von Updates' })).toHaveCount(0);
	await result.getByRole('button', { name: 'Ausblenden' }).click();
	await expect(result).toHaveCount(0);
	// The snapshot is listed with the backups and leads to the service.
	await page.goto('/backups');
	const snapshots = page.getByRole('region', { name: 'Snapshots von Updates' });
	await expectNoSidewaysScroll(page);
	await snapshots.getByRole('link', { name: 'Mealie' }).click();
	await expect(page).toHaveURL(/\/dienst\/203#update$/);
});

test('Abbrechen, Sperren und Einstellung', async ({ page, context, baseURL }) => {
	test.setTimeout(60_000);
	await open(page);
	const csrf = await page.locator('input[name=csrf]').first().inputValue();
	const post = async (form: Record<string, string>) =>
		(await context.request.post('/updates?/start', { headers: { origin: baseURL!, accept: 'application/json', 'accept-language': 'de', 'x-sveltekit-action': 'true' }, form })).text();
	expect(await post({ csrf, kind: 'app', vmid: '100', 'backup-100': 'none', onError: 'stop' })).toContain('App selbst');
	expect(await post({ csrf, kind: 'app', vmid: '202', 'backup-202': 'snapshot', onError: 'stop' })).toContain('Snapshot ist hier nicht möglich');
	expect(await post({ kind: 'app', vmid: '203', 'backup-203': 'none', onError: 'stop' })).toContain('Ungültige Anfrage');

	for (const name of [/Mealie/, /Grafana/]) await page.getByRole('checkbox', { name }).check();
	await start(page).click();
	await page.getByRole('region', { name: 'Laufende Updates' }).getByRole('button', { name: 'Abbrechen' }).click();
	await expect(page.getByRole('region', { name: 'Letzter Lauf' })).toContainText('übersprungen', { timeout: 30_000 });

	await page.goto('/einstellungen');
	await page.getByLabel(/Update-Snapshots löschen nach/).fill('3');
	await page.getByLabel(/Update-Snapshots löschen nach/).blur();
	await expect(page.getByText('Gespeichert.')).toBeVisible();
	await page.goto('/backups');
	await expect(page.getByText('löscht ihn nach 3 Tagen')).toBeVisible();
	// The example snapshot is five days old, so it goes without anyone doing anything.
	await expect(page.getByRole('region', { name: 'Snapshots von Updates' })).not.toContainText('Uptime Kuma', { timeout: 15_000 });
});
