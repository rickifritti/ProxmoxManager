import { expect, test, type Page } from '@playwright/test';
import { chooseScenario, expectNoSidewaysScroll, login, watchConsole } from './helpers.ts';

watchConsole();

/** Nothing German may be left on the page, also in names that are only read aloud. The helper names its snapshots "vor-update-…". */
async function expectEnglish(page: Page) {
	const german = /[äöüß„]|\b(und|oder|Dienste?|läuft|nicht|ist|kein|wird|Sicherung|aktualisiert|Letzter?|Stand|erfolgreich|verfügbar|fehlgeschlagen|Protokoll|frei|von|heute|gestern|vor(?!-(os-)?update-)|angelegt|gerade|Kerne?)\b/i;
	expect(await page.locator('main').innerText()).not.toMatch(german);
	const names = await page.locator('main [aria-label], main [title]').evaluateAll((all) => all.map((one) => `${one.getAttribute('aria-label')} ${one.getAttribute('title')}`));
	expect(names.join('\n')).not.toMatch(german);
	await expectNoSidewaysScroll(page);
}
async function signIn(page: Page, scenario: string) {
	await page.goto('/login');
	await page.getByLabel('Name').fill('demo');
	await page.getByLabel('Password').fill('demo');
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Overview');
	await chooseScenario(page, scenario);
}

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
		await expectEnglish(page);
	});
	test('Updates: auswählen, starten, und danach auf Deutsch ansehen', async ({ page }) => {
		test.setTimeout(60_000);
		await signIn(page, 'healthy');
		await page.context().addCookies([{ name: 'expert', value: '1', url: page.url() }]);
		await page.goto('/updates?art=os');
		await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('OS updates available');
		await expect(page.getByText(/Fixes \d+ vulnerabilities, highest score \d\.\d/).first()).toBeVisible();
		for (const fold of await page.locator('main details:not([open]) > summary').all()) if (await fold.isVisible()) await fold.click();
		await expectEnglish(page);
		await page.goto('/updates');
		await page.getByRole('checkbox', { name: /Mealie/ }).check();
		await page.getByRole('checkbox', { name: /Nginx/ }).check();
		await page.getByText('Options for this run').click();
		await page.getByRole('radio', { name: 'None' }).check({ force: true });
		await expect(page.getByRole('status')).toHaveText('2 updates, 2 without backup');
		await expectEnglish(page);
		await page.getByRole('button', { name: 'Update now' }).click();
		await expect(page.getByRole('region', { name: 'Updates in progress' })).toBeVisible();
		await expectEnglish(page);
		const run = page.getByRole('region', { name: 'Last run' });
		await expect(run).toContainText('1 updated, 1 to update manually', { timeout: 30_000 });
		await expect(run).toContainText('This update asks questions');
		await expectEnglish(page);
		// The same run, seen by someone else.
		await page.context().addCookies([{ name: 'language', value: 'de', url: page.url() }]);
		await page.reload();
		await expect(page.getByRole('region', { name: 'Letzter Lauf' })).toContainText('Dieses Update stellt Fragen');
		// A form inside a form gets lost when the browser reads the page, and the scripts then fail.
		await expect(page.locator('form form')).toHaveCount(0);
	});
	test('Backups, Aufgaben und Speicher', async ({ page }) => {
		await signIn(page, 'problems');
		await page.goto('/backups');
		await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText(/services with problems/);
		await expect(page.getByRole('group', { name: 'History' }).getByRole('button', { name: /^Today: / })).toBeVisible();
		await expect(page.getByRole('img', { name: /^Last 14 days: successful on \d+, failed on \d+/ }).first()).toBeVisible();
		for (const night of await page.getByRole('group', { name: 'History' }).getByRole('button').all()) {
			await night.click();
			await expectEnglish(page);
		}
		await page.getByText('What the traffic light shows').click();
		await expectEnglish(page);
		await page.goto('/aufgaben');
		await expectEnglish(page);
		await page.getByRole('group', { name: 'Filter tasks' }).getByRole('button', { name: /Failed/ }).click();
		await page.getByRole('listitem').filter({ hasText: 'Failed: ' }).first().locator('summary').first().click();
		await expect(page.getByText('Loading log …')).toHaveCount(0);
		await expectEnglish(page);
		await page.goto('/speicher');
		await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('pve-2 is running low on storage');
		await expect(page.getByText(/free of/).first()).toBeVisible();
		await expectEnglish(page);
		await chooseScenario(page, 'node-offline');
		for (const path of ['/speicher', '/backups', '/aufgaben']) {
			await page.goto(path);
			await expectEnglish(page);
		}
	});
	test('Netzwerk, Host und Dienst', async ({ page }) => {
		test.setTimeout(60_000);
		await signIn(page, 'problems');
		await page.context().addCookies([{ name: 'tech', value: '1', url: page.url() }]);
		await page.goto('/netzwerk');
		await expect(page.getByText(/^\d+ services in \d networks? on \d hosts\. The IPs of \d+ are known\.$/)).toBeVisible();
		await expectEnglish(page);
		await page.getByRole('searchbox', { name: 'Search for a name, IP or MAC' }).fill('nowhere');
		await expect(page.locator('main').getByRole('status')).toHaveText('Nothing found. The app does not know devices outside of Proxmox.');
		for (const host of ['pve-1', 'pve-2']) {
			await page.goto(`/host/${host}?zeitraum=woche`);
			await expect(page.getByRole('heading', { name: 'Services on this host' })).toBeVisible();
			await expect(page.getByText('Load (1, 5, 15 min)')).toBeVisible();
			await expect(page.getByRole('group', { name: 'Time range' }).getByRole('link', { name: 'Week' })).toHaveAttribute('aria-current', 'true');
			await expect(page.getByRole('img', { name: /^Received: history, highest value / })).toBeVisible();
			await expectEnglish(page);
		}
		await page.goto('/netzwerk');
		const paths = await page.locator('main a[href*="/dienst/"]').evaluateAll((all) => [...new Set(all.map((one) => one.getAttribute('href')!))]);
		expect(paths.length).toBeGreaterThan(5);
		for (const path of paths) {
			await page.goto(path);
			await expect(page.getByText('Loading log …')).toHaveCount(0);
			await page.getByText('Customize service').click();
			await expectEnglish(page);
		}
		await page.getByLabel('Link', { exact: true }).fill('javascript:alert(1)');
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByText('The link must be a web address, for example http://192.168.1.20:8096.')).toBeVisible();
		await page.goto('/dienst/999');
		await expect(page.locator('main')).toContainText('This service does not exist (anymore).');
		await page.goto('/netzwerk');
		await chooseScenario(page, 'node-offline');
		for (const path of ['/netzwerk', '/host/pve-1', '/host/pve-2', ...paths.slice(0, 2)]) {
			await page.goto(path);
			await expectEnglish(page);
		}
	});
	test('Sicherheitsbericht', async ({ page }) => {
		await signIn(page, 'problems');
		for (const [expert, scenario] of [['0', 'problems'], ['1', 'problems'], ['1', 'old-helper'], ['1', 'healthy']] as const) {
			await chooseScenario(page, scenario);
			await page.context().addCookies([{ name: 'expert', value: expert, url: page.url() }]);
			await page.goto('/bericht');
			await expect(page.getByRole('heading', { name: 'What this report does not know' })).toBeVisible();
			await expect(page).toHaveTitle(/^Security report ProxmoxManager/);
			await expectEnglish(page);
		}
	});
	test('Update Agent mit Befehlen und Token', async ({ page }) => {
		await signIn(page, 'old-helper');
		await page.goto('/');
		await page.getByRole('link', { name: /Update Agent needs an update: pve-2/ }).click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Update Agent');
		const openAll = async () => {
			for (const fold of await page.locator('main details:not([open]) > summary').all()) if (await fold.isVisible()) await fold.click();
		};
		await openAll();
		await expectEnglish(page);
		// The installer only knows its own word for it.
		await page.getByLabel('VMID of the container').fill('none');
		await expect(page.getByRole('region', { name: 'Command for pve-2' })).toContainText('192.168.1.100 keine');
		await page.getByLabel('VMID of the container').fill('x');
		await expect(page.getByText('Enter the VMID of ProxmoxManager above, for example 150.').first()).toBeVisible();
		for (const scenario of ['no-helper', 'wrong-token', 'node-offline']) {
			await chooseScenario(page, scenario);
			await page.goto('/einstellungen/update-agent');
			await openAll();
			await expectEnglish(page);
		}
	});
	test('Benachrichtigungen einrichten', async ({ page }) => {
		await signIn(page, 'healthy');
		await page.goto('/einstellungen/benachrichtigungen');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Notifications');
		await expectEnglish(page);
		await page.getByRole('button', { name: 'Turn on' }).click();
		await page.getByText('No push on your iPhone?').click();
		await page.getByLabel(/^No messages at night/).check();
		await page.getByLabel('To', { exact: true }).fill('22:00');
		await page.getByText('Your own ntfy server').click();
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByText('The quiet hours start and end at the same time.')).toBeVisible();
		await expectEnglish(page);
		await page.getByRole('button', { name: 'Send test message' }).click();
		await expect(page.getByText('The demo did not send anything.')).toBeVisible();
		// Whoever switches it on also decides the language of the messages.
		const log = page.locator('main').getByRole('region', { name: 'Recently sent' });
		await expect(log).toContainText('Test message');
		await chooseScenario(page, 'problems');
		await expect(async () => {
			await page.goto('/einstellungen/benachrichtigungen');
			await expect(log).toContainText('4 problems found', { timeout: 1_000 });
		}).toPass();
		await expect(log).toContainText('Immich: backup failed');
		await expectEnglish(page);
		await expect(page.getByLabel('Language')).toHaveValue('en');
		await page.getByLabel('Language').selectOption('de');
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByText('Saved.')).toBeVisible();
		await page.getByRole('button', { name: 'Send test message' }).click();
		await expect(log).toContainText('Testnachricht');
		await page.reload();
		await expect(page.getByLabel('Language')).toHaveValue('de');
	});
	test('Update der App zeigt nur die englische Beschreibung', async ({ page }) => {
		await signIn(page, 'healthy');
		await page.goto('/konto');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Account');
		await expectEnglish(page);
		await page.goto('/einstellungen');
		await page.getByRole('button', { name: 'View update' }).click();
		const changes = page.getByRole('dialog').getByRole('region', { name: 'Changes' });
		await expect(changes).toContainText('Finds containers by their IP too.');
		await expect(changes).toContainText('The overview reloads by itself again');
		await expect(changes).not.toContainText(/English|Deutsch|Neu\b|Behoben/);
		await expect(page.getByRole('dialog')).not.toContainText(/[äöüß„]/);
		await expectEnglish(page);
	});
	test('Protokoll eines Updates, danach dasselbe auf Deutsch', async ({ page }) => {
		await signIn(page, 'healthy');
		await page.goto('/dienst/103');
		await page.locator('#update summary').getByText('Log', { exact: true }).click();
		const log = page.locator('#update').getByRole('log');
		await expect(log).toContainText('== The service responds with 200 OK');
		await expect(log).toContainText('== Update of vaultwarden\nUpdated successfully!');
		await expectEnglish(page);
		await page.context().addCookies([{ name: 'language', value: 'de', url: page.url() }]);
		await page.reload();
		await page.locator('#update summary').getByText('Protokoll', { exact: true }).click();
		await expect(log).toContainText('== Der Dienst antwortet mit 200 OK');
	});
	test('Zeitpläne: Verlauf, Formular und Ablehnung', async ({ page }) => {
		await signIn(page, 'healthy');
		await page.goto('/zeitplaene');
		await expect(page.getByRole('heading', { name: 'Every Sunday, 04:00' })).toBeVisible();
		const history = page.getByRole('region', { name: 'History' });
		await expect(history).toContainText('2 updated');
		await expect(history.getByRole('button', { name: /Not started\. A backup was running\./ }).first()).toBeAttached();
		await expect(history.getByRole('button', { name: /Nothing to update\./ }).first()).toBeAttached();
		await expectEnglish(page);
		await page.getByRole('button', { name: 'New schedule' }).click();
		const form = page.getByRole('region', { name: 'New schedule' });
		await form.getByText('Monthly').click();
		await form.getByLabel('Day of the month').selectOption('22nd');
		await form.getByText('Snapshot', { exact: true }).click();
		await form.getByLabel('Only certain containers').check();
		await form.getByRole('button', { name: 'Save' }).click();
		await expect(form.getByRole('status')).toHaveText('Select at least one container.');
		await expectEnglish(page);
		await form.getByRole('checkbox', { name: /Mealie/ }).check();
		await form.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByRole('heading', { name: 'On the 22nd of every month, 04:00' })).toBeVisible();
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
