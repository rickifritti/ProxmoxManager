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
const backup = (page: Page, title: string, name: string) => page.getByRole('group', { name: `${title} vorher sichern` }).getByRole('radio', { name });

test('Auswahl, Schnellwahl und Zusammenfassung vor dem Start', async ({ page }) => {
	await open(page);
	await expect(start(page)).toBeDisabled();
	await page.getByRole('button', { name: 'Alle mit Updates' }).click();
	await expect(page.getByText(/^5 Updates, 4 mit Snapshot, 1 mit Backup$/)).toBeVisible();
	await expect(backup(page, 'Immich', 'Snapshot')).toBeDisabled();
	await expect(backup(page, 'Immich', 'Backup')).toBeChecked();
	await expect(page.getByText('/mnt/fotos')).toBeVisible();
	await page.getByRole('button', { name: 'Alle ohne' }).click();
	await expect(page.getByText('5 Updates, 5 ohne Sicherung')).toBeVisible();
	await page.getByRole('button', { name: 'Alle mit Snapshot' }).click();
	await expect(page.getByText('5 Updates, 4 mit Snapshot, 1 mit Backup')).toBeVisible();
	await page.getByRole('button', { name: 'Alle ohne' }).click();
	await page.getByRole('button', { name: 'Meine Standards' }).click();
	await expect(page.getByText('5 Updates, 4 mit Snapshot, 1 mit Backup')).toBeVisible();
	await expectNoSidewaysScroll(page);
	await page.getByRole('button', { name: 'Keine' }).click();
	await expect(start(page)).toBeDisabled();
});

test('Lauf mit Erfolg, Fehler, Eingabe und Bind-Mount', async ({ page }) => {
	test.setTimeout(120_000);
	await open(page);
	for (const name of [/Mealie/, /Grafana/, /Nginx Proxy Manager/, /Jellyfin/]) await page.getByRole('checkbox', { name }).check();
	await expect(page.getByText('4 Updates, 3 mit Snapshot, 1 mit Backup')).toBeVisible();
	await start(page).click();
	const run = page.getByRole('region', { name: 'Laufende Updates' });
	await expect(run).toContainText('von 4 erledigt');
	await expect(start(page)).toHaveCount(0);
	// The run does not depend on the open page.
	await page.goto('/');
	await page.goto('/updates');
	const result = page.getByRole('region', { name: 'Letzter Lauf' });
	await expect(result).toContainText('2 aktualisiert, 1 bitte selbst machen, 1 fehlgeschlagen', { timeout: 90_000 });
	await expect(result).toContainText('Von 3.6.1 auf 3.8.0');
	await expectNoSidewaysScroll(page);
	// The saved default has not changed, and the snapshot is listed.
	await expect(page.getByRole('region', { name: 'Snapshots von Updates' })).toContainText('Mealie');
	await result.getByRole('button', { name: 'Ausblenden' }).click();
	await expect(result).toHaveCount(0);
});

test('Abbrechen, Sperren und Einstellung', async ({ page, context, baseURL }) => {
	test.setTimeout(60_000);
	await open(page);
	const csrf = await page.locator('input[name=csrf]').first().inputValue();
	const post = async (form: Record<string, string>) =>
		(await context.request.post('/updates?/start', { headers: { origin: baseURL!, accept: 'application/json', 'x-sveltekit-action': 'true' }, form })).text();
	expect(await post({ csrf, kind: 'app', vmid: '100', 'backup-100': 'none', onError: 'stop' })).toContain('App selbst');
	expect(await post({ csrf, kind: 'app', vmid: '202', 'backup-202': 'snapshot', onError: 'stop' })).toContain('Snapshot geht hier nicht');
	expect(await post({ kind: 'app', vmid: '203', 'backup-203': 'none', onError: 'stop' })).toContain('Ungültige Anfrage');

	for (const name of [/Mealie/, /Grafana/]) await page.getByRole('checkbox', { name }).check();
	await start(page).click();
	await page.getByRole('region', { name: 'Laufende Updates' }).getByRole('button', { name: 'Abbrechen' }).click();
	await expect(page.getByRole('region', { name: 'Letzter Lauf' })).toContainText('übersprungen', { timeout: 30_000 });

	await page.goto('/einstellungen');
	await page.getByLabel(/Nach so vielen Tagen löscht/).fill('3');
	await page.locator('form[action="?/snapshotDays"]').getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText('Gespeichert.')).toBeVisible();
	await page.goto('/updates');
	await expect(page.getByText('löscht ihn nach 3 Tagen')).toBeVisible();
	// The example snapshot is five days old, so it goes without anyone doing anything.
	await expect(page.getByRole('region', { name: 'Snapshots von Updates' })).not.toContainText('Uptime Kuma', { timeout: 15_000 });
});
