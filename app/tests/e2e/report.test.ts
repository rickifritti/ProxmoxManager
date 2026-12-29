import { expect, test, type Page } from '@playwright/test';
import { chooseScenario, expectNoSidewaysScroll, login, watchConsole } from './helpers.ts';

watchConsole();

const area = (page: Page, name: string) => page.getByRole('row').filter({ has: page.getByRole('rowheader', { name, exact: true }) });
async function openReport(page: Page, { expert }: { expert: boolean }) {
	await page.context().addCookies([{ name: 'expert', value: expert ? '1' : '0', url: page.url() }]);
	await page.goto('/bericht');
	await expect(page.getByRole('heading', { level: 1, name: 'Sicherheitsbericht' }).last()).toBeVisible();
}

test('Der Bericht ist in den Einstellungen verlinkt und zeigt die offenen Punkte', async ({ page }) => {
	await login(page);
	await page.goto('/einstellungen');
	await page.getByRole('link', { name: /^Sicherheitsbericht/ }).click();
	await expect(page).toHaveURL(/\/bericht$/);
	await expect(page).toHaveTitle(/^Sicherheitsbericht ProxmoxManager \d{4}-\d{2}-\d{2}$/);
	await expect(page.getByText('6 Punkte sind offen, 1 davon dringend.')).toBeVisible();
	await expect(area(page, 'Backups')).toContainText('Dringend');
	await expect(area(page, 'Backups')).toContainText('F-01, F-04');
	await expect(area(page, 'Anmeldung an der App')).toContainText('Nur Passwort');
	await expect(area(page, 'Update Agent')).toContainText('In Ordnung');
	await expect(page.getByRole('region', { name: /Feststellungen/ }).getByRole('listitem')).toHaveCount(6);
	await expectNoSidewaysScroll(page);
});

test('Ohne Profi-Ansicht steht da, dass nicht nach Lücken gefragt wurde', async ({ page }) => {
	await login(page);
	await openReport(page, { expert: false });
	await expect(area(page, 'Ausgenutzte Lücken')).toContainText('Unbekannt');
	await expect(page.getByRole('region', { name: /Was dieser Bericht nicht weiß/ })).toContainText('Dafür muss die Profi-Ansicht in den Einstellungen an sein.');
	await expect(page.getByRole('heading', { name: /^Anhang/ })).toHaveCount(0);
});

test('Mit Profi-Ansicht stehen alle Lücken mit Score im Anhang', async ({ page }) => {
	await login(page);
	await openReport(page, { expert: true });
	const list = page.getByRole('region', { name: /^Anhang/ });
	const sudo = list.getByRole('row').filter({ has: page.getByRole('link', { name: 'CVE-2025-32463' }) });
	await expect(sudo).toHaveCount(1);
	await expect(sudo).toContainText('7,8 Hoch');
	await expect(sudo).toContainText('Grafana');
	// Already exploited, so it is the first row after the head of the table
	await expect(list.getByRole('row').nth(1)).toContainText('CVE-2025-32463');
	await expect(area(page, 'Ausgenutzte Lücken')).toContainText('Dringend');
	await expect(page.getByRole('region', { name: /Feststellungen/ }).getByRole('listitem').first()).toContainText('CVE-2025-32463');
	// The update of an app closes holes too
	const immich = list.getByRole('row').filter({ has: page.getByRole('link', { name: 'CVE-2026-23896' }) });
	await expect(immich).toContainText('7,2 Hoch');
	await expect(immich).toContainText('Immich');
	await expect(area(page, 'Lücken in Apps')).toContainText('Updates schließen 2 Lücken in 1 App');
	const apps = page.getByRole('region', { name: /Systeme mit wartenden Updates/ }).getByRole('listitem');
	await expect(apps.filter({ hasText: '2.3.1 → 2.6.3' })).toContainText('2 Lücken');
	await expect(apps.filter({ hasText: '2.13.4 → 2.13.5' })).toContainText('Unbekannt, ob das Lücken schließt');
	await expectNoSidewaysScroll(page);
});

test('Auch auf einem schmalen Handy ist nichts breiter als der Bildschirm', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await login(page);
	await openReport(page, { expert: true });
	await expect(page.getByRole('heading', { name: /^Anhang/ })).toBeVisible();
	await expectNoSidewaysScroll(page);
});

test('Der Bericht enthält keine IP-Adressen', async ({ page }) => {
	await login(page);
	for (const scenario of ['problems', 'old-helper', 'wrong-token']) {
		await chooseScenario(page, scenario);
		await openReport(page, { expert: true });
		// The whole document, with links and hidden parts
		const report = await page.getByRole('article').evaluate((article) => article.outerHTML);
		expect(report).toContain('Grafana');
		expect(report).not.toMatch(/\b\d{1,3}(\.\d{1,3}){3}\b/);
	}
});

test('Gedruckt wird nur der Bericht', async ({ page }) => {
	await login(page);
	await openReport(page, { expert: true });
	await page.evaluate(() => { window.print = () => { document.body.dataset.printed = '1'; }; });
	await page.getByRole('button', { name: 'Als PDF speichern' }).click();
	await expect(page.locator('body')).toHaveAttribute('data-printed', '1');
	await page.emulateMedia({ media: 'print' });
	await expect(page.getByRole('article')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Als PDF speichern' })).toBeHidden();
	await expect(page.getByLabel('Demo')).toBeHidden();
	for (const menu of await page.getByRole('navigation').all()) await expect(menu).toBeHidden();
});

test('Ist Proxmox nicht erreichbar, gibt es keinen Bericht', async ({ page }) => {
	await login(page, 'unreachable');
	await page.goto('/bericht');
	await expect(page.getByText('Proxmox ist nicht erreichbar')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Als PDF speichern' })).toHaveCount(0);
});
