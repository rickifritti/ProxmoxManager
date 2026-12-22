import { expect, test } from '@playwright/test';
import { expectNoSidewaysScroll, login, watchConsole } from './helpers.ts';

watchConsole();

test('ohne Anmeldung ist nichts zu sehen', async ({ page, request }) => {
	await page.goto('/dienst/104');
	await expect(page).toHaveURL('/login');
	for (const path of ['/__data.json', '/dienst/104/__data.json', '/speicher']) {
		expect(await (await request.get(path)).text()).not.toContain('jellyfin');
	}
});

test('falsches Passwort wird erklärt', async ({ page }) => {
	await page.goto('/login');
	await page.getByLabel('Name').fill('demo');
	await page.getByLabel('Passwort').fill('falsch');
	await page.getByRole('button', { name: 'Anmelden' }).click();
	await expect(page.getByRole('alert')).toHaveText('Name oder Passwort stimmt nicht.');
	await expect(page.getByLabel('Name')).toHaveValue('demo');
});

test('Cookie ist geschützt und Änderungen brauchen den CSRF-Wert', async ({ page, context, baseURL }) => {
	await login(page);
	const cookie = (await context.cookies()).find((c) => c.name === 'demo-session');
	expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Strict' });
	const headers = { origin: baseURL! };
	const response = await context.request.post('/einstellungen?/poolLimit', { headers, form: { poolLimit: '60' } });
	expect(response.status()).toBe(403);
	const foreign = await context.request.post('/abmelden', { headers: { origin: 'http://boese.example' }, form: { csrf: 'x' } });
	expect(foreign.status()).toBe(403);
});

test('Startseite beantwortet, ob alles läuft', async ({ page }) => {
	await login(page);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('2 Dinge brauchen dich');
	await expectNoSidewaysScroll(page);
	await page.getByRole('link', { name: /Paperless.*Ansehen/ }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Paperless');
	await expect(page.getByText('Ausgefallen')).toBeVisible();
});

test('alle Demo-Fälle sind verständlich', async ({ page }) => {
	await login(page, 'healthy');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Alles läuft');
	await page.getByLabel('Demo').selectOption('node-offline');
	await expect(page.getByText('Host pve-3 ist offline')).toBeVisible();
	await page.goto('/dienst/303');
	await expect(page.getByText('Host pve-3 ist offline. Deshalb')).toBeVisible();
	await page.getByLabel('Demo').selectOption('unreachable');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Proxmox ist nicht erreichbar');
	await page.getByText('Originalmeldung').click();
	await expect(page.getByText('EHOSTUNREACH')).toBeVisible();
	await page.goto('/speicher');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Proxmox ist nicht erreichbar');
	await page.getByLabel('Demo').selectOption('problems');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('2 Dinge brauchen dich');
});

test('Dienst lässt sich anpassen, Eingaben überstehen die Aktualisierung', async ({ page }) => {
	await login(page);
	await page.goto('/dienst/203');
	const name = page.getByLabel('Name', { exact: true });
	await page.getByText('Dienst anpassen').click();
	await name.fill('Kochbuch');
	await page.waitForResponse((r) => r.url().includes('__data.json'), { timeout: 15_000 });
	await expect(name).toHaveValue('Kochbuch');
	await page.getByLabel('Link').fill('javascript:alert(1)');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText('Der Link muss eine Webadresse sein')).toBeVisible();
	await expect(name).toHaveValue('Kochbuch');
	await page.getByLabel('Link').fill('192.168.1.203:9000');
	await page.getByTitle('Bücher').click();
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText('Gespeichert.')).toBeVisible();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kochbuch');
	await expect(page.getByRole('link', { name: 'Öffnen', exact: true })).toHaveAttribute('href', 'http://192.168.1.203:9000/');

	await page.goto('/');
	const menu = page.getByRole('button', { name: 'Aktionen für Kochbuch' });
	await menu.click();
	await page.getByRole('button', { name: 'Zu Favoriten' }).click();
	const favorites = page.locator('section', { has: page.getByRole('heading', { name: 'Favoriten' }) });
	await expect(favorites.getByRole('link', { name: 'Kochbuch', exact: true })).toBeVisible();
	await menu.click();
	await page.getByRole('button', { name: 'Aus Favoriten entfernen' }).click();
	await expect(favorites.getByRole('link', { name: 'Kochbuch', exact: true })).toBeHidden();
	await menu.click();
	await expect(page.getByRole('button', { name: 'Zu Favoriten' })).toBeVisible();
	await page.goto('/dienst/203');
	await page.getByText('Dienst anpassen').click();
	await name.fill('');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mealie');
});

test('Verlauf, Speicher und Einstellungen', async ({ page }) => {
	await login(page);
	await page.goto('/dienst/104');
	await page.getByRole('link', { name: 'Woche' }).click();
	await expect(page).toHaveURL(/zeitraum=woche/);
	await expect(page.getByRole('img', { name: /^CPU: Verlauf/ })).toBeVisible();
	await expect(page.getByText('Nicht im Backup, weil vom Host eingebunden: /mnt/medien')).toBeVisible();
	await expectNoSidewaysScroll(page);

	await page.goto('/speicher');
	await expect(page.getByRole('meter', { name: 'Metadaten' })).toHaveCount(3);
	await expectNoSidewaysScroll(page);

	await page.goto('/einstellungen');
	await page.getByRole('checkbox', { name: /Technik-Ansicht/ }).check();
	await page.getByText('Dunkel').click();
	await expectNoSidewaysScroll(page);
	await page.goto('/');
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await expect(page.getByText('RAM').first()).toBeVisible();
	await expectNoSidewaysScroll(page);
	await page.goto('/einstellungen');
	await page.getByRole('button', { name: 'Abmelden' }).click();
	await expect(page).toHaveURL('/login');
});
