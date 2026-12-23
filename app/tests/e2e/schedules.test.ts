import { expect, test, type Page } from '@playwright/test';
import { chooseScenario, expectNoSidewaysScroll, login, watchConsole } from './helpers.ts';

watchConsole();

async function open(page: Page) {
	await login(page, 'problems');
	await chooseScenario(page, 'healthy');
	await page.goto('/updates');
	await page.getByRole('link', { name: /Zeitpläne/ }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Zeitpläne' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Zeitpläne' })).toHaveAttribute('aria-current', 'page');
}
const entry = (page: Page, title: string) =>
	page.getByRole('list', { name: 'Zeitpläne' }).getByRole('listitem').filter({ has: page.getByRole('heading', { name: title }) });

test('Anlegen, ändern, pausieren und löschen', async ({ page }) => {
	await open(page);
	await expect(entry(page, 'Jeden Sonntag, 04:00')).toContainText(/Nächster Lauf: So/);
	await page.getByRole('button', { name: 'Neuer Zeitplan' }).click();
	const form = page.getByRole('region', { name: 'Neuer Zeitplan' });
	await form.getByText('Monatlich').click();
	await form.getByLabel('Tag im Monat').selectOption('15');
	await form.getByLabel('Uhrzeit').fill('03:30');
	await form.getByLabel('Nur bestimmte Container').check();
	await expect(form.getByRole('checkbox', { name: /ProxmoxManager/ })).toHaveCount(0);
	await form.getByRole('button', { name: 'Speichern' }).click();
	await expect(form.getByRole('status')).toHaveText('Wähle mindestens einen Container.');
	await form.getByRole('checkbox', { name: /Mealie/ }).check();
	await expect(form.getByRole('radio', { name: 'Wie beim Dienst' })).toBeChecked();
	await form.getByText('Backup', { exact: true }).click();
	await expectNoSidewaysScroll(page);
	await form.getByRole('button', { name: 'Speichern' }).click();
	await expect(form).toHaveCount(0);

	const monthly = entry(page, 'Am 15. jedes Monats, 03:30');
	await expect(monthly).toContainText('Mealie');
	await expect(monthly).toContainText('Mit Backup');
	await monthly.getByRole('button', { name: 'Pausieren' }).click();
	await expect(monthly).toContainText('Pausiert');
	await monthly.getByRole('button', { name: 'Fortsetzen' }).click();
	await expect(monthly).toContainText('Nächster Lauf');
	await monthly.getByRole('button', { name: 'Bearbeiten' }).click();
	await expect(monthly.getByRole('checkbox', { name: /Mealie/ })).toBeChecked();
	await expect(monthly.getByRole('radio', { name: 'Backup' })).toBeChecked();
	await expect(monthly.getByLabel('Uhrzeit')).toHaveValue('03:30');
	await monthly.getByText('Täglich').click();
	await monthly.getByRole('button', { name: 'Speichern' }).click();
	const daily = entry(page, 'Jeden Tag, 03:30');
	await daily.getByRole('button', { name: 'Bearbeiten' }).click();
	await daily.getByRole('button', { name: 'Zeitplan löschen' }).click();
	await expect(daily).toHaveCount(0);
	await expectNoSidewaysScroll(page);
});

test('Lauf mit Sicherung, Ergebnis auf der Startseite', async ({ page, context, baseURL }) => {
	test.setTimeout(90_000);
	await open(page);
	const csrf = await page.locator('input[name=csrf]').first().inputValue();
	const post = async (form: Record<string, string>) =>
		(await context.request.post('/zeitplaene?/save', { headers: { origin: baseURL!, accept: 'application/json', 'x-sveltekit-action': 'true' }, form })).text();
	const rest = { kind: 'app', repeat: 'daily', time: '03:00', zone: 'Europe/Berlin', scope: 'some', backup: 'snapshot', onError: 'stop' };
	// The app itself can never be part of a schedule.
	expect(await post({ csrf, ...rest, vmid: '100' })).toContain('kann die App nicht aktualisieren');
	expect(await post({ ...rest, vmid: '203' })).toContain('Ungültige Anfrage');
	expect(await post({ csrf, ...rest, vmid: '203' })).toContain('success');
	await page.reload();
	const daily = entry(page, 'Jeden Tag, 03:00');
	await daily.getByRole('button', { name: 'Jetzt ausführen' }).click();
	await expect(daily).toContainText('Zuletzt: heute', { timeout: 20_000 });
	await expect(daily).toContainText('1 aktualisiert', { timeout: 60_000 });

	await page.goto('/');
	await page.getByRole('link', { name: /Geplante Updates: 1 aktualisiert/ }).click();
	const result = page.getByRole('region', { name: 'Letzter Lauf' });
	await expect(result).toContainText('Nach Zeitplan');
	await expect(page.getByRole('region', { name: 'Snapshots von Updates' })).toContainText('Mealie');
	await result.getByRole('button', { name: 'Ausblenden' }).click();
	await expect(result).toHaveCount(0);

	// A second run finds nothing left to do.
	// The old address still works.
	await page.goto('/updates/zeitplaene');
	await expect(page).toHaveURL(/\/zeitplaene$/);
	await daily.getByRole('button', { name: 'Jetzt ausführen' }).click();
	await expect(daily).toContainText('Nichts zu aktualisieren.', { timeout: 20_000 });
	await page.goto('/');
	await expect(page.getByText('Geplante Updates')).toHaveCount(0);
});

test('Automatisch zurückrollen und die Version danach überspringen', async ({ page }) => {
	test.setTimeout(90_000);
	await open(page);
	await page.getByRole('button', { name: 'Neuer Zeitplan' }).click();
	const form = page.getByRole('region', { name: 'Neuer Zeitplan' });
	const undo = form.getByRole('checkbox', { name: 'Bei Fehler automatisch zurückrollen' });
	// Each container decides for itself here.
	await undo.check();
	await expect(form).toContainText('Das gilt für jeden Container, der einen Snapshot bekommt.');
	await form.getByText('Backup', { exact: true }).click();
	await expect(undo).toBeDisabled();
	await expect(undo).not.toBeChecked();
	await expect(form).toContainText('Ein Backup stellst du in Proxmox selbst wieder her.');
	await form.getByText('Snapshot', { exact: true }).click();
	await expect(undo).toBeChecked();
	await expect(form).toContainText('Geht nicht bei: ');
	await expectNoSidewaysScroll(page);
	await form.getByText('Täglich').click();
	await form.getByLabel('Uhrzeit').fill('02:00');
	await form.getByLabel('Nur bestimmte Container').check();
	await form.getByRole('checkbox', { name: /Grafana/ }).check();
	await form.getByRole('button', { name: 'Speichern' }).click();

	const daily = entry(page, 'Jeden Tag, 02:00');
	await expect(daily).toContainText('Mit Snapshot, bei Fehler automatisch zurückrollen');
	await daily.getByRole('button', { name: 'Jetzt ausführen' }).click();
	await expect(daily).toContainText('1 zurückgerollt', { timeout: 60_000 });
	await page.goto('/');
	await expect(page.getByText('Grafana: Update hat nicht geklappt, alte Version läuft wieder')).toBeVisible();
	await page.goto('/dienst/105');
	await expect(page.locator('#update')).toContainText('Zeitpläne überspringen Version 12.3.1');
	await expect(page.locator('#update')).toContainText('Dieses Update wurde zurückgerollt.');
	await expectNoSidewaysScroll(page);

	await page.goto('/zeitplaene');
	await daily.getByRole('button', { name: 'Jetzt ausführen' }).click();
	await expect(daily).toContainText('zuletzt nicht geklappt hat: Grafana', { timeout: 20_000 });
	await daily.getByRole('button', { name: 'Bearbeiten' }).click();
	await expect(daily.getByRole('checkbox', { name: 'Bei Fehler automatisch zurückrollen' })).toBeChecked();
	await daily.getByRole('button', { name: 'Zeitplan löschen' }).click();
	await expect(daily).toHaveCount(0);
});
