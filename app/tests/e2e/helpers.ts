import { expect, test, type Page } from '@playwright/test';

/** Right after a page load, the choice can come before the scripts and get lost. So it is repeated until it is sent. */
export async function chooseScenario(page: Page, scenario: string) {
	await expect(async () => {
		const sent = page.waitForResponse((r) => r.url().endsWith('/demo'), { timeout: 2_000 });
		await Promise.all([sent, page.getByLabel('Demo').selectOption(scenario)]);
	}).toPass({ timeout: 15_000 });
	await expect(page.getByLabel('Demo')).toHaveValue(scenario);
}

export async function login(page: Page, scenario = 'problems') {
	await page.goto('/login');
	await page.getByLabel('Name').fill('demo');
	await page.getByLabel('Passwort').fill('demo');
	await page.getByRole('button', { name: 'Anmelden' }).click();
	await expect(page.getByLabel('Demo')).toBeVisible();
	if ((await page.getByLabel('Demo').inputValue()) !== scenario) await chooseScenario(page, scenario);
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
