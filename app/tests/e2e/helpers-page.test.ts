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
	await expect(missing).toContainText('install.sh 192.168.1.13 192.168.1.100 100');
	await expect(missing).toContainText('proxmoxmanager-agent pve-3 192.168.1.13');
	await expectNoSidewaysScroll(page);

	// Typed values go into the commands, wrong ones never do.
	await page.getByLabel('IP', { exact: true }).fill('192.168.1.77');
	await expect(old).toContainText('install.sh 192.168.1.12 192.168.1.77 100');
	await page.getByLabel('IP', { exact: true }).fill('1; ls');
	await expect(old).toHaveCount(0);
	await expect(page.getByText('proxmoxmanager-agent')).toHaveCount(0);
	await expect(card(page, 'pve-2')).toContainText('Trage oben die IP von ProxmoxManager ein');
});

test('Ohne Agent lässt sich jeder Host einrichten, danach ist Ruhe', async ({ page }) => {
	await login(page, 'no-helper');
	await page.goto('/einstellungen');
	await page.getByRole('link', { name: /Update Agent 3 nicht eingerichtet/ }).click();
	for (const [name, ip] of [['pve-1', '192.168.1.11'], ['pve-2', '192.168.1.12'], ['pve-3', '192.168.1.13']] as const) {
		await expect(card(page, name)).toContainText('2. Host in ProxmoxManager eintragen');
		await expect(card(page, name)).toContainText(`proxmoxmanager-agent ${name} ${ip}`);
	}
	await expectNoSidewaysScroll(page);

	await chooseScenario(page, 'healthy');
	await page.goto('/einstellungen');
	await expect(page.getByRole('link', { name: /Update Agent/ })).toContainText('Auf allen Hosts aktuell');
	await page.goto('/');
	await expect(page.getByText('Update Agent aktualisieren:')).toHaveCount(0);
});

test('Der Info-Knopf zeigt, was Agent und API-Schlüssel dürfen', async ({ page }) => {
	await login(page, 'healthy');
	await page.goto('/einstellungen/update-agent');
	await page.getByRole('button', { name: 'Was darf der Agent?' }).click();
	const dialog = page.getByRole('dialog', { name: 'Was darf der Agent?' });
	await expect(dialog).toContainText('Er läuft als root');
	await expect(dialog).toContainText('pct snapshot <VMID>');
	await expect(dialog).toContainText('Freie Befehle annehmen');
	await expect(dialog).toContainText('VM.PowerMgmt');
	await expect(dialog).not.toContainText('SDN.Audit');
	await expect(dialog).not.toContainText('Der Schlüssel hat weitere Rechte');
	await expect(dialog.getByRole('checkbox')).toHaveCount(0);
	// The end of the long list can be reached, and the button is always there.
	await expect(dialog.getByRole('button', { name: 'Schließen' })).toBeInViewport();
	await dialog.getByText('VM.PowerMgmt').scrollIntoViewIfNeeded();
	await expect(dialog.getByText('VM.PowerMgmt')).toBeInViewport();
	await expectNoSidewaysScroll(page);
	await dialog.getByRole('button', { name: 'Schließen' }).click();
	await expect(dialog).toBeHidden();
});

test('Die alte Adresse führt zum Update Agent', async ({ page }) => {
	await login(page, 'healthy');
	await page.goto('/einstellungen/update-helfer');
	await expect(page).toHaveURL(/\/einstellungen\/update-agent$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Update Agent' })).toBeVisible();
});

test('Falscher Token: Der Host zeigt seinen, und die App bekommt ihn', async ({ page }) => {
	await login(page, 'wrong-token');
	await page.goto('/einstellungen/update-agent');
	const broken = card(page, 'pve-2');
	await expect(broken).toContainText('Der Update Agent lehnt die App ab');
	await expect(broken).not.toContainText('Der Auftrag ist möglicherweise trotzdem angekommen');
	await expect(broken).toContainText('cat /etc/proxmoxmanager-helper/token');
	await expect(broken).toContainText('proxmoxmanager-agent pve-2 192.168.1.12');
	await expectNoSidewaysScroll(page);
});

test('Eigener Token, solange sich Hosts einen teilen, sonst nur erneuern', async ({ page }) => {
	await login(page, 'old-helper');
	await page.goto('/einstellungen/update-agent');
	await card(page, 'pve-1').getByText('Eigenen Token einrichten').click();
	await expect(card(page, 'pve-1')).toContainText('denselben Token wie ein anderer');
	await expect(card(page, 'pve-1')).toContainText('1. Neuen Token erzeugen');
	await expect(card(page, 'pve-1').getByRole('region', { name: 'pve-1, Schritt 2' })).toContainText('proxmoxmanager-agent pve-1 192.168.1.11');
	await expectNoSidewaysScroll(page);
	await expect(card(page, 'pve-3').getByText('Eigenen Token einrichten')).toHaveCount(0);
	await chooseScenario(page, 'healthy');
	await page.goto('/einstellungen/update-agent');
	await expect(page.getByText('Eigenen Token einrichten')).toHaveCount(0);
	await expect(card(page, 'pve-1').getByText('Token erneuern')).toBeVisible();
});
