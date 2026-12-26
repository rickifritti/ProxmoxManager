import { expect, test } from '@playwright/test';
import { chooseScenario, expectNoSidewaysScroll, login, watchConsole } from './helpers.ts';

watchConsole();

test.describe('Browser auf Englisch', () => {
	test.use({ locale: 'en-US' });
	test('Anmeldung, Menü und Übersicht sind englisch', async ({ page }) => {
		await page.goto('/login');
		await expect(page.locator('html')).toHaveAttribute('lang', 'en');
		await page.getByLabel('Name').fill('demo');
		await page.getByLabel('Password').fill('wrong');
		await page.getByRole('button', { name: 'Sign in' }).click();
		await expect(page.getByRole('alert')).toHaveText('Wrong name or password.');
		await page.getByLabel('Password').fill('demo');
		await page.getByRole('button', { name: 'Sign in' }).click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Overview');
		await chooseScenario(page, 'problems');
		await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('4 problems found');
		await expect(page.getByRole('link', { name: 'Paperless is not running' })).toBeVisible();
		await expect(page.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name: 'Schedules' }).filter({ visible: true })).toHaveCount(1);
		// Nothing German may be left on this page.
		expect(await page.locator('main').innerText()).not.toMatch(/[äöüß„]|\b(und|Dienste?|läuft|nicht|ist)\b/i);
		await expectNoSidewaysScroll(page);
	});
});

test('Sprache lässt sich umstellen und bleibt', async ({ page }) => {
	await login(page);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Übersicht');
	await page.goto('/einstellungen');
	await page.getByLabel('Sprache').selectOption('en');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings');
	await expect(page.getByLabel('Language')).toHaveValue('en');
	expect(await page.locator('main').innerText()).not.toMatch(/[äöüß„]/);
	await expectNoSidewaysScroll(page);
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Overview');
	await page.goto('/einstellungen');
	await page.getByLabel('Language').selectOption('auto');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Einstellungen');
});
