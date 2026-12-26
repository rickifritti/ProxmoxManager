import { expect, test, type Page } from '@playwright/test';
import { chooseScenario, expectNoSidewaysScroll, login, watchConsole } from './helpers.ts';

watchConsole();
const card = (page: Page, name: string) =>
	page.getByRole('list', { name: 'Hosts' }).locator('> li').filter({ has: page.getByRole('heading', { name }) });

test('Veralteter und fehlender Agent mit fertigen Befehlen', async ({ page }) => {
	await login(page, 'old-helper');
	await page.goto('/');
	await page.getByRole('link', { name: /Update Agent aktualisieren: pve-2/ }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Update Agent' })).toBeVisible();
	await expect(page.getByLabel('IP', { exact: true })).toHaveValue('192.168.1.100');
	await expect(page.getByLabel('VMID des Containers')).toHaveValue('100');

	await expect(card(page, 'pve-1')).toContainText('Aktuell');
	const old = page.getByRole('region', { name: 'Befehl für pve-2' });
	await expect(card(page, 'pve-2')).toContainText('Update nötig');
	await expect(old).toContainText('install.sh 192.168.1.12 192.168.1.100 100');
	await card(page, 'pve-2').getByRole('button', { name: /Kopieren/ }).click();
	await expect(card(page, 'pve-2').getByRole('status')).toHaveText(/Kopiert|Markiert/);

	const missing = card(page, 'pve-3');
	await expect(missing).toContainText('Nicht eingerichtet');
	await expect(missing).toContainText('scp root@192.168.1.11:');
	await expect(missing).toContainText('&,pve-3=https://192.168.1.13:8010');
	await expectNoSidewaysScroll(page);

	// Typed values go into the commands, wrong ones never do.
	await page.getByLabel('IP', { exact: true }).fill('192.168.1.77');
	await expect(old).toContainText('install.sh 192.168.1.12 192.168.1.77 100');
	await page.getByLabel('IP', { exact: true }).fill('1; ls');
	await expect(old).toHaveCount(0);
	await expect(card(page, 'pve-2')).toContainText('Trage oben die IP von ProxmoxManager ein');
});

test('Ohne Agent kommt erst ein Host dran, danach ist Ruhe', async ({ page }) => {
	await login(page, 'no-helper');
	await page.goto('/einstellungen');
	await page.getByRole('link', { name: /Update Agent 3 nicht eingerichtet/ }).click();
	await expect(card(page, 'pve-1')).toContainText('3. Host in ProxmoxManager eintragen');
	await expect(card(page, 'pve-2')).toContainText('Richte zuerst pve-1 ein');
	await expectNoSidewaysScroll(page);

	await chooseScenario(page, 'healthy');
	await page.goto('/einstellungen');
	await expect(page.getByRole('link', { name: /Update Agent/ })).toContainText('Auf allen Hosts aktuell');
	await page.goto('/');
	await expect(page.getByText('Update Agent aktualisieren:')).toHaveCount(0);
});

test('Die alte Adresse führt zum Update Agent', async ({ page }) => {
	await login(page, 'healthy');
	await page.goto('/einstellungen/update-helfer');
	await expect(page).toHaveURL(/\/einstellungen\/update-agent$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Update Agent' })).toBeVisible();
});

test('Falscher Token: Der Befehl holt den richtigen von einem anderen Host', async ({ page }) => {
	await login(page, 'wrong-token');
	await page.goto('/einstellungen/update-agent');
	const broken = card(page, 'pve-2');
	await expect(broken).toContainText('Der Update Agent lehnt die App ab');
	await expect(broken).not.toContainText('Der Auftrag kam vielleicht trotzdem an');
	await expect(broken).toContainText('scp root@192.168.1.11:');
	await expectNoSidewaysScroll(page);
});

test('Token erst nach dem Passwort, danach ist er wieder weg', async ({ page }) => {
	const token = 'de'.repeat(32);
	await login(page, 'wrong-token');
	await page.goto('/einstellungen/update-agent');
	expect(await page.content()).not.toContain(token);
	const open = page.getByRole('button', { name: /Token anzeigen/ });
	const dialog = page.getByRole('dialog');
	await open.click();
	await dialog.getByLabel('Passwort').fill('falsch');
	await dialog.getByRole('button', { name: 'Anzeigen' }).click();
	await expect(dialog.getByRole('alert')).toHaveText('Das Passwort stimmt nicht.');
	await dialog.getByLabel('Passwort').fill('demo');
	await dialog.getByRole('button', { name: 'Anzeigen' }).click();
	await expect(dialog).toContainText(token);
	await expect(dialog).toContainText(/schließt sich in \d+ s/);
	await expectNoSidewaysScroll(page);
	await dialog.getByRole('button', { name: 'Schließen' }).click();
	expect(await page.content()).not.toContain(token);
	await open.click();
	await expect(dialog.getByLabel('Passwort')).toHaveValue('');
});
