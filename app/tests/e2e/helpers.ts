import { expect, test, type Page } from '@playwright/test';

export async function login(page: Page, scenario = 'problems') {
	await page.goto('/login');
	await page.getByLabel('Name').fill('demo');
	await page.getByLabel('Passwort').fill('demo');
	await page.getByRole('button', { name: 'Anmelden' }).click();
	await expect(page.getByLabel('Demo')).toBeVisible();
	const select = page.getByLabel('Demo');
	if ((await select.inputValue()) !== scenario) {
		await Promise.all([page.waitForResponse((r) => r.url().endsWith('/demo')), select.selectOption(scenario)]);
		await expect(page.getByLabel('Demo')).toHaveValue(scenario);
	}
}

export async function expectNoSidewaysScroll(page: Page) {
	const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
	expect(extra).toBeLessThanOrEqual(0);
}

/** Fails a test when the page reports script errors, blocked content or broken hydration. */
export function watchConsole() {
	let consoleErrors: string[];
	test.beforeEach(({ page }) => {
		consoleErrors = [];
		page.on('pageerror', (error) => consoleErrors.push(error.message));
		page.on('console', (message) => {
			if (/Content.Security.Policy|hydration/i.test(message.text())) consoleErrors.push(message.text());
		});
	});
	test.afterEach(() => expect(consoleErrors).toEqual([]));
}
