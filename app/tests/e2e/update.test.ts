import { expect, test, type Page } from '@playwright/test';
import { chooseScenario, expectNoSidewaysScroll, login, watchConsole } from './helpers.ts';

watchConsole();

/** Switching the demo case also undoes all updates. */
async function reset(page: Page) {
	await login(page, 'problems');
	await chooseScenario(page, 'healthy');
	await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('Alles läuft');
}
const panel = (page: Page) => page.locator('#update');
const start = (page: Page) => panel(page).getByRole('button', { name: 'Jetzt aktualisieren' }).click();
const slow = { timeout: 20_000 };

test('Update mit Snapshot, Live-Log und Zurückrollen', async ({ page }) => {
	await reset(page);
	await page.goto('/dienst/203');
	await expect(panel(page)).toContainText('Version 3.8.0 ist verfügbar.');
	const state = page.getByRole('region', { name: 'Zustand' });
	await expect(state).toContainText(/seit \d/);
	await expect(page.locator('#log').getByRole('region')).not.toContainText('Wird geladen');
	const opened: string[] = [];
	page.on('request', (request) => {
		if (/\/(protokoll\/\w+|log)$/.test(request.url())) opened.push(new URL(request.url()).pathname);
	});
	await start(page);
	await expect(panel(page).getByRole('log')).toContainText('Stopping Service', slow);
	await expect(page.getByRole('button', { name: 'Herunterfahren' })).toHaveCount(0);
	// The running time of the container would look like that of the update.
	await expect(state).toContainText('Wird aktualisiert');
	await expect(state).not.toContainText(/seit \d/);
	// The page has new data every second by now. The logs must not start again each time, that flickers.
	expect(opened).toEqual([expect.stringMatching(/^\/dienst\/203\/protokoll\/\w+$/)]);
	// The update does not depend on the open page.
	await page.reload();
	await expect(panel(page).getByRole('log')).toContainText('== Prüfen');
	await expect(panel(page)).toContainText('Aktualisiert von 3.6.1 auf 3.8.0', slow);
	await expect(panel(page)).toContainText('Aktuell, Version 3.8.0');

	await panel(page).getByRole('button', { name: 'Zurückrollen …' }).click();
	const dialog = page.getByRole('dialog', { name: 'Mealie zurückrollen?' });
	await expect(dialog).toContainText('gehen verloren');
	await dialog.getByRole('button', { name: 'Abbrechen' }).click();
	await expect(dialog).toBeHidden();
	await panel(page).getByRole('button', { name: 'Zurückrollen …' }).click();
	await dialog.getByRole('button', { name: 'Zurückrollen' }).click();
	await expect(panel(page).getByRole('group', { name: 'Letzter Lauf' })).toContainText('Zurückgerollt', slow);
	await expect(panel(page)).toContainText('Version 3.8.0 ist verfügbar.');
	await expect(panel(page).getByRole('button', { name: 'Zurückrollen …' })).toHaveCount(0);
	await expectNoSidewaysScroll(page);
});

test('Ohne Sicherung gibt es kein Zurück, Eingaben sind kein Fehler', async ({ page }) => {
	await reset(page);
	await page.goto('/dienst/102');
	await panel(page).getByText('Nichts', { exact: true }).click();
	await expect(panel(page)).toContainText('lässt sich der alte Stand nicht wiederherstellen');
	await start(page);
	await expect(panel(page)).toContainText('Manuelles Update nötig', slow);
	await expect(panel(page)).toContainText('Zurückrollen ist deshalb nicht möglich');
	await expect(panel(page).getByRole('button', { name: 'Zurückrollen …' })).toHaveCount(0);
	// The choice was for one run only.
	await expect(panel(page).getByRole('radio', { name: 'Snapshot' })).toBeChecked();

	await page.goto('/');
	await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('Ein Dienst mit Problemen');
	await page.goto('/dienst/102');
	const mute = panel(page).getByRole('button', { name: 'Nicht mehr melden' });
	await mute.click();
	const muted = panel(page).getByText('Wird nicht mehr gemeldet.');
	await expect(muted).toBeVisible();
	await expect(mute).toHaveCount(0);
	await page.reload();
	await expect(muted).toBeVisible();
	await expect(mute).toHaveCount(0);
	await expectNoSidewaysScroll(page);
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('Alles läuft');
	// A new problem is reported again.
	await page.goto('/dienst/102');
	await panel(page).getByText('Nichts', { exact: true }).click();
	await start(page);
	await expect(mute).toBeVisible(slow);
	await expect(muted).toHaveCount(0);
});

test('Die Sicherung lässt sich ohne Update merken', async ({ page }) => {
	await reset(page);
	for (const choice of ['Backup', 'Snapshot']) {
		await page.goto('/dienst/102');
		await panel(page).getByText(choice, { exact: true }).click();
		await panel(page).getByRole('button', { name: 'Für diesen Dienst merken' }).click();
		await expect(panel(page).getByRole('status')).toHaveText(`Gemerkt: Für diesen Dienst ist ab jetzt „${choice}“ vorgewählt.`);
		await expectNoSidewaysScroll(page);
		await page.goto('/dienst/102');
		await expect(panel(page).getByRole('radio', { name: choice })).toBeChecked();
		await expect(panel(page).getByRole('button', { name: 'Für diesen Dienst merken' })).toHaveCount(0);
	}
});

test('Bind-Mount, eigener Container und fehlender Agent', async ({ page, context, baseURL }) => {
	await reset(page);
	await page.goto('/dienst/104');
	await expect(panel(page).getByRole('radio', { name: 'Snapshot' })).toBeDisabled();
	await expect(panel(page).getByRole('radio', { name: 'Backup' })).toBeChecked();
	await expect(panel(page)).toContainText('Nicht im Backup: /mnt/medien');
	await expect(panel(page)).toContainText('Es wird auf backup-nas gespeichert.');

	const csrf = await page.locator('input[name=csrf]').first().inputValue();
	const post = async (path: string, form: Record<string, string>) => {
		const response = await context.request.post(path, { headers: { origin: baseURL!, accept: 'application/json', 'accept-language': 'de', 'x-sveltekit-action': 'true' }, form });
		return response.text();
	};
	expect(await post('/dienst/104?/update', { csrf, kind: 'app', backup: 'snapshot' })).toContain('Snapshot ist hier nicht möglich');
	expect(await post('/dienst/104?/update', { csrf, kind: 'app', backup: 'rm -rf' })).toContain('Wähle');
	expect(await post('/dienst/100?/update', { csrf, kind: 'app', backup: 'none' })).toContain('App selbst');
	expect(await post('/dienst/100?/update', { csrf, kind: 'os', backup: 'none' })).toContain('App selbst');
	expect(await post('/dienst/203?/rollback', { csrf, job: 'x' })).toContain('muss bestätigt werden');
	expect(await post('/dienst/203?/update', { backup: 'none' })).toContain('Ungültige Anfrage');
	for (const [vmid, reason] of [[100, 'Undryx Server selbst'], [301, 'nicht in VMs'], [305, 'Tag „community-script“ fehlt']] as const) {
		await page.goto(`/dienst/${vmid}`);
		await expect(panel(page)).toContainText(reason);
		await expect(panel(page).getByRole('button', { name: 'Jetzt aktualisieren' })).toHaveCount(0);
		// The system can be updated without the community scripts.
		await expect(panel(page).getByRole('button', { name: 'OS aktualisieren' })).toHaveCount(vmid === 305 ? 1 : 0);
	}
	expect(await post('/dienst/305?/update', { csrf, kind: 'app', backup: 'none' })).toContain('community-script');
	await page.goto('/updates');
	await page.getByText('Update-Befehl nicht möglich (4)').click();
	await expect(page.getByRole('listitem').filter({ hasText: 'testcontainer' })).toContainText('community-script');
	await page.goto('/host/pve-3');
	await expect(page.getByRole('link', { name: /testcontainer/ })).toContainText('Update-Befehl nicht möglich');

	await page.goto('/');
	await chooseScenario(page, 'no-helper');
	await page.goto('/dienst/203');
	await expect(panel(page)).toContainText('Der Update Agent fehlt');
	await expect(panel(page).getByRole('button', { name: 'Jetzt aktualisieren' })).toHaveCount(0);
});

test('Letzte Logs eines Containers', async ({ page, context }) => {
	await reset(page);
	await page.goto('/dienst/203');
	const log = page.getByRole('region', { name: 'Logs des Containers' });
	await expect(log).toContainText('mealie[214]: GET /api/health 200');
	await page.locator('#log').getByRole('button', { name: 'Aktualisieren' }).click();
	await expect(log).toContainText('mealie[214]');
	await expectNoSidewaysScroll(page);

	// Neither the app's own container nor a VM or an unknown number.
	expect(await (await context.request.get('/dienst/100/log', { headers: { 'accept-language': 'de' } })).text()).toContain('App selbst');
	expect((await context.request.get('/dienst/999/log')).status()).toBe(503);
	await page.goto('/dienst/100');
	await expect(page.locator('#log')).toHaveCount(0);

	await page.goto('/');
	await chooseScenario(page, 'no-helper');
	await page.goto('/dienst/203');
	await expect(page.locator('#log')).toContainText('Der Update Agent fehlt');
});

test('Host-Seite und Netzwerk eines Dienstes', async ({ page }) => {
	await reset(page);
	await page.getByRole('link', { name: /^pve-2/ }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('pve-2');
	await expect(page.getByRole('meter', { name: 'RAM' })).toBeVisible();
	await expect(page.getByText('192.168.1.12/24')).toBeVisible();
	await expect(page.getByRole('img', { name: /Empfangen/ })).toBeVisible();
	await expectNoSidewaysScroll(page);
	await page.getByRole('link', { name: /Mealie/ }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mealie');
	await expect(page.getByText(/^BC:24:11/)).toBeVisible();
	await expect(page.getByText('vmbr0')).toBeVisible();
	await expectNoSidewaysScroll(page);
	expect((await page.goto('/host/gibt-es-nicht'))?.status()).toBe(404);
});

test('AdGuard wird in der eigenen Weboberfläche aktualisiert, das steht dabei', async ({ page }) => {
	await reset(page);
	await page.goto('/updates');
	const section = page.getByRole('region', { name: 'Ohne Update-Befehl' });
	await expect(section).toContainText('Version 0.107.71 ist verfügbar, installiert ist 0.107.69. Diese App aktualisierst du in ihrer Weboberfläche.');
	await expect(section.getByRole('checkbox')).toHaveCount(0);
	await expect(page.getByRole('region', { name: 'Stand' })).toContainText('1 ohne Update-Befehl');
	await expectNoSidewaysScroll(page);
	await section.getByRole('link', { name: 'AdGuard Home' }).click();
	await expect(panel(page)).toContainText('Diese App aktualisierst du in ihrer Weboberfläche.');
	await expect(panel(page)).not.toContainText('unbekannt');
	await expect(panel(page).getByRole('button', { name: 'Jetzt aktualisieren' })).toHaveCount(0);
});

test('Ein Update, das Fragen stellen kann, hat vorher einen Hinweis', async ({ page }) => {
	await reset(page);
	await page.goto('/updates');
	const note = 'Bei älteren Installationen stellt dieses Update Fragen.';
	await expect(page.getByRole('listitem').filter({ hasText: 'Nginx Proxy Manager' })).toContainText(note);
	await expect(page.getByRole('listitem').filter({ hasText: 'Mealie' })).not.toContainText(note);
	await expectNoSidewaysScroll(page);
	await page.goto('/dienst/102');
	await expect(panel(page)).toContainText(note);
});
