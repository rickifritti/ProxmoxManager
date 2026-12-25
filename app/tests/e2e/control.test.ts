import { expect, test, type Page } from '@playwright/test';
import { chooseScenario, expectNoSidewaysScroll, login, watchConsole } from './helpers.ts';

watchConsole();

/** Switching the demo case also undoes everything that was started or stopped. */
async function reset(page: Page) {
	await login(page, 'healthy');
	await chooseScenario(page, 'problems');
	await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('4 Probleme gefunden');
}

test('Starten behebt das Problem direkt von der Startseite', async ({ page }) => {
	await reset(page);
	await page.getByRole('button', { name: 'Paperless starten' }).click();
	await expect(page.getByText('Startet …').first()).toBeVisible({ timeout: 1000 });
	await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('3 Probleme gefunden');
	await expect(page.getByRole('region', { name: 'Stand' })).toContainText('13 laufen, 1 startet, 2 aus');
	await expect(page.getByText('Paperless läuft', { exact: true })).toBeVisible({ timeout: 8000 });
});

test('Suche mit der Tastatur startet Jellyfin neu', async ({ page }) => {
	await reset(page);
	const input = page.getByRole('combobox', { name: /suchen/ });
	// The shortcut works as soon as the page has loaded its script.
	await expect(async () => {
		if (!(await input.isVisible())) await page.keyboard.press('ControlOrMeta+k');
		await expect(input).toBeVisible({ timeout: 300 });
	}).toPass();
	await input.fill('jelly neu');
	await expect(page.getByRole('listbox', { name: 'Treffer' }).getByRole('option').first()).toHaveText(/Jellyfin neu starten/);
	await expectNoSidewaysScroll(page);
	await page.keyboard.press('Enter');
	await expect(page.getByText('Startet neu …').first()).toBeVisible({ timeout: 1000 });
	await expect(page.getByText('Jellyfin ist neu gestartet')).toBeVisible({ timeout: 15_000 });
});

test('Hängt ein Dienst, hilft hartes Stoppen, aber nur nach Rückfrage', async ({ page }) => {
	await reset(page);
	await page.goto('/dienst/301');
	await page.getByRole('button', { name: 'Herunterfahren' }).click();
	await expect(page.getByText('Der Dienst reagiert nicht auf das Herunterfahren')).toBeVisible({ timeout: 12_000 });
	await page.getByRole('button', { name: 'Hart stoppen …' }).last().click();
	const dialog = page.getByRole('dialog');
	await expect(dialog).toContainText('OpenMediaVault hart stoppen?');
	await expect(dialog).toContainText('geht verloren');
	await dialog.getByRole('button', { name: 'Abbrechen' }).click();
	await expect(dialog).toBeHidden();
	await expect(page.getByRole('group', { name: 'Aktionen' }).getByRole('button', { name: 'Herunterfahren' })).toBeEnabled();
	await page.getByRole('button', { name: 'Hart stoppen …' }).last().click();
	await dialog.getByRole('button', { name: 'Hart stoppen' }).click();
	await expect(page.getByRole('button', { name: 'Starten' })).toBeVisible({ timeout: 8000 });
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('4 Probleme gefunden');
});

test('Gesperrt, eigener Container und Aufgaben', async ({ page, context, baseURL }) => {
	await reset(page);
	await page.goto('/dienst/302');
	await page.getByRole('button', { name: 'Neu starten' }).click();
	await expect(page.getByText('Der Dienst ist gerade gesperrt')).toBeVisible({ timeout: 8000 });
	await page.getByRole('button', { name: 'Meldung schließen' }).click();
	await expect(page.getByText('Der Dienst ist gerade gesperrt')).toBeHidden();

	await page.goto('/dienst/100');
	await expect(page.getByText('läuft die App selbst')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Herunterfahren' })).toHaveCount(0);
	const csrf = await page.locator('input[name=csrf]').first().inputValue();
	const post = (form: Record<string, string>) =>
		context.request.post('/aktion', { headers: { origin: baseURL! }, form });
	expect((await post({ csrf, vmid: '100', action: 'shutdown' })).status()).toBe(409);
	expect((await post({ csrf, vmid: '104', action: 'stop' })).status()).toBe(400);
	expect((await post({ csrf, vmid: '104', action: 'destroy' })).status()).toBe(400);
	expect((await post({ vmid: '104', action: 'shutdown' })).status()).toBe(403);

	await page.goto('/aufgaben');
	await expect(page.getByRole('heading', { name: 'Eine Aufgabe läuft gerade' })).toBeVisible();
	// The backup job of all hosts is one row, with the services in it.
	const job = page.getByRole('listitem').filter({ hasText: /Backup · \d+ Dienste/ }).first();
	await expect(job).toContainText('Fehlgeschlagen: Immich · pve-1, pve-2, pve-3');
	await job.getByText(/Backup · \d+ Dienste/).click();
	await expect(job.getByText('Meldung von Proxmox: CT is locked (snapshot-delete)')).toBeVisible();
	await job.getByText('Protokoll von pve-2').click();
	await expect(job.getByText('Backup job finished with errors')).toBeVisible();

	await page.getByRole('button', { name: /^Fehlgeschlagen/ }).click();
	await expect(page.getByText('Paketlisten aktualisieren')).toBeHidden();
	await expect(page.getByText('Der Dienst ließ sich nicht starten')).toBeVisible();
	await page.getByText('Start · testcontainer').click();
	await expect(page.getByText('lxc.hook.pre-start')).toBeVisible();
	await expectNoSidewaysScroll(page);
	await page.getByRole('link', { name: 'testcontainer öffnen' }).click();
	await expect(page.getByRole('heading', { name: 'testcontainer' })).toBeVisible();
});

test('Gewolltes lässt sich direkt an der Meldung abhaken und zurücknehmen', async ({ page, context, baseURL }) => {
	await reset(page);
	const title = page.getByRole('heading', { level: 2 }).first();
	const messages = page.getByRole('list', { name: 'Braucht dich' });
	const csrf = await page.locator('input[name=csrf]').first().inputValue();
	const post = (form: Record<string, string>) => context.request.post('/aktion', { headers: { origin: baseURL! }, form });

	await page.getByRole('button', { name: 'Paperless: Darf aus sein' }).click();
	await expect(title).toHaveText('3 Probleme gefunden');
	await expect(messages).not.toContainText('Paperless');
	await expectNoSidewaysScroll(page);
	await page.getByRole('button', { name: 'Rückgängig' }).click();
	await expect(messages).toContainText('Paperless läuft nicht');
	await expect(page.getByRole('button', { name: 'Rückgängig' })).toBeHidden();

	await page.getByRole('button', { name: 'Immich: Kein Backup nötig' }).click();
	await expect(messages).not.toContainText('Immich');
	await page.getByRole('button', { name: 'Rückgängig' }).click();
	await expect(messages).toContainText('Immich: Backup fehlgeschlagen');

	// Several services share one message, so the user picks. These two have no backup in the demo.
	for (const vmid of ['204', '305']) expect((await post({ csrf, quiet: 'noBackup', vmid, on: '0' })).status()).toBe(200);
	await page.reload({ waitUntil: 'networkidle' });
	await expect(messages).toContainText('3 Dienste ohne aktuelles Backup');
	await page.getByRole('button', { name: 'Kein Backup nötig …' }).click();
	const dialog = page.getByRole('dialog', { name: 'Welche brauchen kein Backup?' });
	await expect(dialog.getByRole('button', { name: 'Übernehmen' })).toBeDisabled();
	await dialog.getByRole('checkbox', { name: /windows-11/i }).check();
	await dialog.getByRole('checkbox', { name: /testcontainer/ }).check();
	await dialog.getByRole('button', { name: 'Übernehmen' }).click();
	await expect(dialog).toBeHidden();
	await expect(page.getByText('2 Dienste brauchen kein Backup')).toBeVisible();
	await expect(messages).not.toContainText('ohne aktuelles Backup');

	expect((await post({ csrf, quiet: 'favorite', vmid: '104', on: '1' })).status()).toBe(400);
	expect((await post({ csrf, quiet: 'noBackup', vmid: '999', on: '1' })).status()).toBe(404);
	expect((await post({ quiet: 'noBackup', vmid: '104', on: '1' })).status()).toBe(403);
});
