import { expect, test, type Page } from '@playwright/test';
import { chooseScenario, expectNoSidewaysScroll, login, watchConsole } from './helpers.ts';

watchConsole();
const card = (page: Page, name: string) =>
	page.getByRole('list', { name: 'Hosts' }).locator('> li').filter({ has: page.getByRole('heading', { name }) });

test('Veralteter und fehlender Helfer mit fertigen Befehlen', async ({ page }) => {
	await login(page, 'old-helper');
	await page.goto('/');
	await page.getByRole('link', { name: /Update-Helfer aktualisieren: pve-2/ }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Update-Helfer' })).toBeVisible();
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

test('Ohne Helfer kommt erst ein Host dran, danach ist Ruhe', async ({ page }) => {
	await login(page, 'no-helper');
	await page.goto('/einstellungen');
	await page.getByRole('link', { name: /Update-Helfer 3 nicht eingerichtet/ }).click();
	await expect(card(page, 'pve-1')).toContainText('3. Host in ProxmoxManager eintragen');
	await expect(card(page, 'pve-2')).toContainText('Richte zuerst pve-1 ein');
	await expectNoSidewaysScroll(page);

	await chooseScenario(page, 'healthy');
	await page.goto('/einstellungen');
	await expect(page.getByRole('link', { name: /Update-Helfer/ })).toContainText('Auf allen Hosts aktuell');
	await page.goto('/');
	await expect(page.getByText('Update-Helfer aktualisieren')).toHaveCount(0);
});
