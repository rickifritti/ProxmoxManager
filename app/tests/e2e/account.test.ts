import { DatabaseSync } from 'node:sqlite';
import { expect, test, type Page } from '@playwright/test';
import { codeAt } from '../../src/lib/server/auth/second-factor.ts';
import { expectNoSidewaysScroll, login, waitForScripts, watchConsole } from './helpers.ts';

watchConsole();
const PAGE = '/konto';
const NEW_PASSWORD = 'ein-neues-langes-passwort';

async function signIn(page: Page, password = 'demo') {
	await page.goto('/login');
	await page.getByLabel('Name').fill('demo');
	await page.getByLabel('Passwort').fill(password);
	await page.getByRole('button', { name: 'Anmelden' }).click();
}
/** Waits until it is done. Before that, the login page leads back to the overview. */
async function signOut(page: Page) {
	await page.getByRole('button', { name: 'Abmelden', exact: true }).click();
	await expect(page).toHaveURL('/login');
}

test('Was vor dem Laden der Skripte eingetippt wurde, bleibt stehen', async ({ page }) => {
	let release = () => {};
	const held = new Promise<void>((resolve) => { release = resolve; });
	await page.route(/\.js$/, async (route) => { await held; await route.continue(); });
	await page.goto('/login', { waitUntil: 'commit' });
	await page.getByLabel('Name').fill('demo');
	await page.getByLabel('Passwort').fill('falsch');
	release();
	await page.waitForLoadState('networkidle');
	await expect(page.getByLabel('Name')).toHaveValue('demo');
	await expect(page.getByLabel('Passwort')).toHaveValue('falsch');
	// Also after a refusal
	await page.getByRole('button', { name: 'Anmelden' }).click();
	await expect(page.getByRole('alert')).toHaveText('Name oder Passwort stimmt nicht.');
	await expect(page.getByLabel('Name')).toHaveValue('demo');
});

test('zweiter Faktor: einrichten, damit anmelden, ausschalten', async ({ page }) => {
	await login(page);
	await page.getByRole('link', { name: 'Konto' }).click();
	await expect(page.getByRole('region', { name: 'Angemeldet als' })).toContainText('demo');
	await expect(page.getByText('Anmeldung nur mit Passwort')).toBeVisible();
	await page.getByRole('button', { name: 'Einrichten …' }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByLabel('Aktuelles Passwort').fill('falsch');
	await dialog.getByRole('button', { name: 'Weiter' }).click();
	await expect(dialog.getByRole('alert')).toHaveText('Das aktuelle Passwort ist falsch.');
	await dialog.getByLabel('Aktuelles Passwort').fill('demo');
	await dialog.getByRole('button', { name: 'Weiter' }).click();

	await expect(dialog.getByRole('img', { name: 'QR-Code' })).toBeVisible();
	await expect(dialog.getByRole('link', { name: 'In einer App auf diesem Gerät öffnen' })).toHaveAttribute('href', /^otpauth:\/\/totp\/ProxmoxManager:demo\?secret=/);
	await dialog.getByText('Schlüssel manuell eingeben').click();
	const secret = (await dialog.getByRole('region', { name: 'Schlüssel' }).innerText()).replace(/\s/g, '');
	await dialog.getByLabel(/Gib dann den Code ein/).fill('12');
	await dialog.getByRole('button', { name: 'Einschalten' }).click();
	await expect(dialog.getByRole('alert')).toContainText('Der Code stimmt nicht.');
	const used = codeAt(secret, Date.now());
	await dialog.getByLabel(/Gib dann den Code ein/).fill(used);
	await dialog.getByRole('button', { name: 'Einschalten' }).click();
	const codes = (await dialog.getByRole('region', { name: 'Wiederherstellungscodes' }).innerText()).trim().split('\n');
	expect(codes).toHaveLength(10);
	await page.keyboard.press('Escape');
	await expect(dialog).toBeVisible();
	await dialog.getByRole('button', { name: 'Ich habe sie gespeichert' }).click();
	await expect(dialog).toBeHidden();
	await expect(page.getByText('Noch 10 Wiederherstellungscodes')).toBeVisible();
	await expectNoSidewaysScroll(page);

	await page.goto(PAGE);
	await signOut(page);
	await signIn(page);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Code eingeben');
	// The password alone opens nothing.
	expect((await page.request.get('/speicher', { maxRedirects: 0 })).status()).toBe(303);
	await page.getByLabel('Code aus der App').fill(used);
	await page.getByRole('button', { name: 'Anmelden' }).click();
	await expect(page.getByRole('alert')).toContainText('wurde bereits verwendet');
	await expectNoSidewaysScroll(page);
	await page.getByRole('button', { name: 'Zurück' }).click();
	await expect(page.getByLabel('Passwort')).toBeVisible();

	await signIn(page);
	await page.getByLabel('Code aus der App').fill(codeAt(secret, Date.now() + 30_000));
	await page.getByRole('button', { name: 'Anmelden' }).click();
	await expect(page).toHaveURL('/');

	await page.goto(PAGE);
	await signOut(page);
	await signIn(page);
	await page.getByRole('button', { name: 'Kein Zugriff auf das Handy?' }).click();
	await page.getByLabel('Wiederherstellungscode').fill(codes[0]!);
	await page.getByRole('button', { name: 'Anmelden' }).click();
	await expect(page).toHaveURL('/');

	await page.goto(PAGE);
	await expect(page.getByText('Noch 9 Wiederherstellungscodes')).toBeVisible();
	const confirm = async (open: string, code: string, submit: string) => {
		await page.getByRole('button', { name: open }).click();
		await dialog.getByLabel('Aktuelles Passwort').fill('demo');
		await dialog.getByLabel(/Code aus der App oder/).fill(code);
		await dialog.getByRole('button', { name: submit }).click();
	};
	await confirm('Neue Wiederherstellungscodes …', codes[1]!, 'Erstellen');
	const renewed = (await dialog.getByRole('region', { name: 'Wiederherstellungscodes' }).innerText()).trim().split('\n');
	await dialog.getByRole('button', { name: 'Ich habe sie gespeichert' }).click();
	await confirm('Ausschalten …', codes[2]!, 'Ausschalten');
	await expect(dialog.getByRole('alert')).toContainText('Der Code stimmt nicht');
	await dialog.getByLabel('Aktuelles Passwort').fill('demo');
	await dialog.getByLabel(/Code aus der App oder/).fill(renewed[0]!);
	await dialog.getByRole('button', { name: 'Ausschalten' }).click();
	await expect(dialog).toBeHidden();
	await expect(page.getByRole('button', { name: 'Einrichten …' })).toBeVisible();
});

test('Geräte: einzeln und alle anderen abmelden', async ({ page, browser, baseURL }) => {
	await login(page);
	const others = await Promise.all([1, 2, 3].map(async () => {
		const other = waitForScripts(await (await browser.newContext({ baseURL, locale: 'de-DE' })).newPage());
		await signIn(other);
		await expect(other).toHaveURL('/');
		return other;
	}));
	await page.goto(PAGE);
	const devices = page.getByRole('region', { name: 'Angemeldete Geräte' });
	const before = await devices.getByRole('listitem').count();
	expect(before).toBeGreaterThanOrEqual(4);
	await expect(devices.getByRole('listitem').first()).toContainText('Dieses Gerät');
	await expect(devices.getByRole('listitem').first()).toContainText('Safari');
	await expectNoSidewaysScroll(page);
	await devices.getByRole('button', { name: / abmelden$/ }).first().click();
	await expect(devices.getByRole('status')).toHaveText('1 Gerät ist abgemeldet.');
	await expect(devices.getByRole('listitem')).toHaveCount(before - 1);
	await devices.getByRole('button', { name: 'Alle anderen Geräte abmelden' }).click();
	await expect(devices.getByRole('listitem')).toHaveCount(1);
	for (const other of others) {
		await other.goto('/speicher');
		await expect(other).toHaveURL('/login');
		await other.context().close();
	}
});

test('Nach 7 Tagen ohne Nutzung abgemeldet, eine offene Seite allein zählt nicht', async ({ page }) => {
	const DAY = 86_400_000;
	/** The newest session is the one of this test. */
	const newest = 'token_hash = (SELECT token_hash FROM sessions ORDER BY created_at DESC LIMIT 1)';
	const inDb = <T>(run: (db: DatabaseSync) => T): T => {
		const db = new DatabaseSync(`test-results/data-${test.info().project.name}/demo.db`);
		try {
			db.exec('PRAGMA busy_timeout = 3000');
			return run(db);
		} finally {
			db.close();
		}
	};
	const setUsed = (daysAgo: number) => inDb((db) => db.prepare(`UPDATE sessions SET used_at = ? WHERE ${newest}`).run(Date.now() - daysAgo * DAY));
	const usedDaysAgo = () => inDb((db) => Math.round((Date.now() - (db.prepare(`SELECT used_at FROM sessions WHERE ${newest}`).get() as { used_at: number }).used_at) / DAY));
	const refreshed = () => page.waitForResponse((response) => response.url().includes('__data.json'));

	await page.clock.install();
	await login(page);
	await page.goto('/speicher');
	setUsed(6);
	for (let round = 0; round < 2; round++) await Promise.all([refreshed(), page.clock.runFor(10_000)]);
	expect(usedDaysAgo()).toBe(6);
	// A key counts, but it is not reported more often than every five minutes.
	await page.clock.runFor(5 * 60_000);
	expect(usedDaysAgo()).toBe(6);
	await page.keyboard.press('Shift');
	await expect.poll(usedDaysAgo).toBe(0);
	setUsed(6);
	await page.goto('/speicher');
	expect(usedDaysAgo()).toBe(0);

	setUsed(8);
	await page.clock.runFor(10_000);
	await expect(page).toHaveURL('/login');
	const reason = page.getByText('Du hast ProxmoxManager hier 7 Tage nicht benutzt.');
	await expect(reason).toBeVisible();
	await expectNoSidewaysScroll(page);
	await signIn(page);
	await expect(page).toHaveURL('/');
	await page.goto(PAGE);
	await page.getByRole('button', { name: 'Abmelden', exact: true }).click();
	await expect(page.getByLabel('Passwort')).toBeVisible();
	await expect(reason).toHaveCount(0);
});

// The last one, because the password "demo" is gone afterwards.
test('Passwort ändern meldet nur die anderen Geräte ab', async ({ page, browser, baseURL }) => {
	await login(page);
	const other = waitForScripts(await (await browser.newContext({ baseURL, locale: 'de-DE' })).newPage());
	await signIn(other);
	await expect(other).toHaveURL('/');
	await page.goto(PAGE);
	await page.getByRole('button', { name: 'Passwort ändern …' }).click();
	const dialog = page.getByRole('dialog');
	const change = async (current: string, next: string, again = next) => {
		await dialog.getByLabel('Aktuelles Passwort').fill(current);
		await dialog.getByLabel('Neues Passwort', { exact: false }).first().fill(next);
		await dialog.getByLabel('Neues Passwort wiederholen').fill(again);
		await dialog.getByRole('button', { name: 'Ändern' }).click();
	};
	const alert = dialog.getByRole('alert');
	await change('demo', 'qwerty123456');
	await expect(alert).toContainText('weit verbreitet');
	await change('demo', NEW_PASSWORD, `${NEW_PASSWORD}x`);
	await expect(alert).toHaveText('Die Passwörter sind verschieden.');
	await change('falsch', NEW_PASSWORD);
	await expect(alert).toHaveText('Das aktuelle Passwort ist falsch.');
	await change('demo', NEW_PASSWORD);
	await expect(dialog).toBeHidden();
	await expect(page.getByText('Das Passwort ist geändert.')).toBeVisible();
	// The page goes on with its new session, also for changes.
	await expect(page.getByRole('region', { name: 'Angemeldete Geräte' }).getByRole('listitem')).toHaveCount(1);
	await other.goto('/speicher');
	await expect(other).toHaveURL('/login');
	await other.context().close();
	await page.goto(PAGE);
	await signOut(page);
	await signIn(page);
	await expect(page.getByRole('alert')).toHaveText('Name oder Passwort stimmt nicht.');
	await signIn(page, NEW_PASSWORD);
	await expect(page).toHaveURL('/');
});
