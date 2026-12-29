import { request as startRequest } from 'node:http';
import { expect, test } from '@playwright/test';
import { chooseScenario, expectNoSidewaysScroll, login, watchConsole } from './helpers.ts';

watchConsole();

test('ohne Anmeldung ist nichts zu sehen', async ({ page, request }) => {
	await page.goto('/dienst/104');
	await expect(page).toHaveURL('/login');
	for (const path of ['/__data.json', '/dienst/104/__data.json', '/speicher']) {
		expect(await (await request.get(path)).text()).not.toContain('jellyfin');
	}
});

test('auch Skripte und Bilder kommen mit dem Schutz vor falschen Dateitypen', async ({ request }) => {
	const script = /_app\/immutable\/[^"]+\.js/.exec(await (await request.get('/login')).text())![0];
	for (const path of ['/login', `/${script}`]) {
		const response = await request.get(path);
		expect(response.status()).toBe(200);
		expect(response.headersArray().filter(({ name }) => name.toLowerCase() === 'x-content-type-options').map(({ value }) => value)).toEqual(['nosniff']);
	}
});

test('jede Seite verbietet fremde Skripte und das Einbetten', async ({ request }) => {
	const response = await request.get('/login');
	const policy = response.headers()['content-security-policy']!;
	const rules = Object.fromEntries(policy.split(';').map((rule) => rule.trim().split(/\s+/)).map(([name, ...values]) => [name, values]));
	expect(rules).toMatchObject({
		'default-src': ["'self'"], 'object-src': ["'none'"], 'base-uri': ["'none'"], 'form-action': ["'self'"], 'frame-ancestors': ["'none'"]
	});
	// Only scripts of the app and the one that starts the page, which has a new mark each time.
	expect(rules['script-src']).toEqual(["'self'", expect.stringMatching(/^'nonce-[\w+/=]{20,}'$/)]);
	expect((await request.get('/login')).headers()['content-security-policy']).not.toBe(policy);
	expect(response.headers()['x-frame-options']).toBe('DENY');
});

test('kaputte und zu große Anfragen ohne Anmeldung sind kein Fehler der App', async ({ request, baseURL }) => {
	const status = async (path: string) =>
		new Promise<number | undefined>((resolve, reject) => {
			// Sent as it is. A browser would repair the address.
			startRequest({ host: 'localhost', port: new URL(baseURL!).port, path }, (answer) => {
				answer.resume();
				resolve(answer.statusCode);
			}).on('error', reject).end();
		});
	for (const path of ['/%ff%zz', '/%ff', '/dienst/%c0%af', '/api/%ff']) expect([path, await status(path)]).toEqual([path, 400]);
	const post = (type: string, data: string) => request.post('/login?/password', { headers: { origin: baseURL!, 'content-type': type }, data });
	for (const type of ['multipart/form-data', 'multipart/form-data; boundary=x']) expect([type, (await post(type, 'abc')).status()]).toEqual([type, 400]);
	const form = 'application/x-www-form-urlencoded';
	expect((await post(form, `name=demo&password=${'x'.repeat(520 * 1024)}`)).status()).toBe(413);
	expect((await post(form, 'name=demo&password=falsch')).status()).not.toBe(400);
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
	await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('4 Probleme gefunden');
	await expectNoSidewaysScroll(page);
	const off = page.getByRole('link', { name: 'testcontainer', exact: true });
	await expect(off).toBeHidden();
	await page.getByText('Ausgeschaltet (2)').click();
	await expect(off).toBeVisible();
	await expect(page.getByRole('link', { name: 'Paperless', exact: true })).toBeVisible();
	await page.getByRole('link', { name: 'Paperless läuft nicht' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Paperless');
	await expect(page.getByText('Ausgefallen')).toBeVisible();
});

test('alle Demo-Fälle sind verständlich', async ({ page }) => {
	await login(page, 'healthy');
	await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('Alles läuft');
	await chooseScenario(page, 'node-offline');
	await expect(page.getByText('Host pve-3 ist offline')).toBeVisible();
	await page.goto('/dienst/303');
	await expect(page.getByText('Host pve-3 ist offline. Deshalb')).toBeVisible();
	await chooseScenario(page, 'unreachable');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Proxmox ist nicht erreichbar');
	await page.getByText('Originalmeldung').click();
	await expect(page.getByText('EHOSTUNREACH')).toBeVisible();
	await page.goto('/speicher');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Proxmox ist nicht erreichbar');
	await chooseScenario(page, 'problems');
	await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('4 Probleme gefunden');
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
	await page.goto('/dienst/304');
	const disk = page.locator('#backups').getByText('/opt/freshrss/data (mp0)');
	await expect(page.locator('#backups')).toContainText('Gesichert');
	await expect(disk).toBeHidden();
	await page.getByText('1 Platte ist nicht im Backup').click();
	await expect(disk).toBeVisible();
	await expectNoSidewaysScroll(page);

	await page.goto('/speicher');
	await expect(page.getByRole('meter', { name: 'Metadaten' })).toHaveCount(3);
	await expectNoSidewaysScroll(page);

	await page.goto('/einstellungen');
	await page.getByRole('checkbox', { name: /Technik-Ansicht/ }).check();
	await page.getByText('Dunkel, Grün').click();
	await page.reload();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'green');
	await expect(page.getByRole('radio', { name: 'Dunkel, Grün' })).toBeChecked();
	await page.getByText('Dunkel, Orange').click();
	await expectNoSidewaysScroll(page);
	await page.goto('/');
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await expect(page.getByText('RAM').first()).toBeVisible();
	await expectNoSidewaysScroll(page);
	await page.getByRole('link', { name: 'Konto' }).click();
	await page.getByRole('button', { name: 'Abmelden', exact: true }).click();
	await expect(page).toHaveURL('/login');
});

test('Backup-Ampel zeigt das Schlimmste zuerst und erklärt es', async ({ page }) => {
	await login(page);
	await page.getByRole('link', { name: 'Backups', exact: true }).filter({ visible: true }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Backups');
	await expect(page.getByRole('region', { name: 'Stand' })).toContainText('2 Dienste mit Problemen');
	await expect(page.getByRole('img', { name: '12 von 14 Diensten gesichert' })).toBeVisible();
	const timeline = page.getByRole('group', { name: 'Verlauf' });
	await expect(timeline.getByRole('button')).toHaveCount(14);
	await expect(timeline).toContainText('12 erfolgreich, 1 fehlgeschlagen');
	await timeline.getByRole('button').nth(5).click();
	await expect(timeline).toContainText('13 erfolgreich');
	await expect(timeline).toContainText('Ohne Backup an diesem Tag: Uptime Kuma');
	const rows = page.getByRole('region', { name: 'Mit Problemen' }).getByRole('listitem');
	await expect(rows).toHaveCount(2);
	await expect(rows.nth(0)).toContainText('Immich');
	await expect(rows.nth(0).getByRole('img', { name: /^Letzte 14 Tage: an 1\d erfolgreich, an [12] fehlgeschlagen$/ })).toBeVisible();
	await expect(rows.nth(0)).toContainText('gesperrt');
	await expect(rows.nth(1)).toContainText('Zu alt');
	await expectNoSidewaysScroll(page);
	await rows.nth(0).getByRole('link').click();
	const section = page.locator('#backups');
	await expect(section.getByText('Fehlgeschlagen', { exact: true })).toBeVisible();
	await expect(section.getByText(/Zuletzt erfolgreich/)).toBeVisible();
	await section.getByText('Originalmeldung').click();
	await expect(section.getByText('CT is locked (snapshot-delete)')).toBeVisible();
	await expectNoSidewaysScroll(page);

	await page.goto('/dienst/205');
	await page.getByText('Dienst anpassen').click();
	const exempt = page.getByRole('checkbox', { name: /Braucht kein Backup/ });
	await exempt.check();
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.locator('#backups').getByText('Bewusst ohne Backup')).toBeVisible();
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('3 Probleme gefunden');
	await page.goto('/dienst/205');
	await page.getByText('Dienst anpassen').click();
	await exempt.uncheck();
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.locator('#backups').getByText('Zu alt')).toBeVisible();
});

test('Prognose und Tage ohne Backup', async ({ page }) => {
	await login(page);
	await page.goto('/speicher');
	const state = page.getByRole('region', { name: 'Stand' });
	await expect(state).toContainText('Speicher auf pve-2 wird knapp');
	await expect(state).toContainText(/Voraussichtlich in etwa \d+ Wochen voll/);
	await expect(state.getByRole('img', { name: 'pve-2: 88 % belegt' })).toBeVisible();
	await page.getByRole('link', { name: 'Einstellungen' }).click();
	const days = page.getByLabel(/Backup ist zu alt nach/);
	await expect(days).toHaveValue('7');
	const form = page.locator('form', { has: days });
	await days.fill('95');
	await days.blur();
	await expect(form.getByText('Nicht gespeichert. Wähle zwischen 1 und 90 Tagen.')).toBeVisible();
	await days.fill('20');
	await days.blur();
	// Exact, because “Nicht gespeichert.” from before is still there until the answer comes.
	await expect(form.getByText('Gespeichert.', { exact: true })).toBeVisible();
	await page.goto('/backups');
	await expect(page.getByRole('region', { name: 'Gesichert' })).toBeVisible();
	await expect(page.getByText('Zu alt')).toBeHidden();
	await page.goto('/einstellungen');
	await days.fill('7');
	await days.blur();
	await expect(form.getByText('Gespeichert.')).toBeVisible();
});

test('Netzwerk zeigt alle Netze, doppelte IPs und findet Adressen', async ({ page }) => {
	await login(page);
	await page.goto('/dienst/104');
	await page.getByRole('link', { name: 'Alle Netze ansehen' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Netzwerk' })).toBeVisible();
	const state = page.getByRole('region', { name: 'Stand' });
	await expect(state.getByRole('heading', { name: 'Eine IP ist doppelt vergeben' })).toBeVisible();
	await expect(state).toContainText('16 Dienste in 2 Netzen auf 3 Hosts. Von 12 ist die IP bekannt.');
	await expect(page.getByRole('list', { name: 'Hinweise' })).toContainText('192.168.1.103 ist doppelt vergeben');
	const untagged = page.getByRole('region', { name: 'Ohne VLAN' });
	await expect(untagged).toContainText('192.168.1.0/24 · Gateway 192.168.1.1 · 14 Dienste');
	await expect(untagged.getByRole('link', { name: /Grafana.*doppelt/ })).toBeVisible();
	await expect(page.getByRole('region', { name: 'VLAN 30' }).getByRole('link')).toHaveCount(2);
	await expect(page.getByRole('region', { name: 'Hosts' })).toContainText('bond0 (enp2s0, enp3s0)');
	await expectNoSidewaysScroll(page);

	const search = page.getByRole('searchbox', { name: 'Name, IP oder MAC suchen' });
	await search.fill('192.168.1.104');
	await expect(untagged.getByRole('link')).toHaveCount(1);
	await search.fill('bc-24-11-00-68');
	await expect(untagged.getByRole('link')).toContainText('BC:24:11:00:68');
	await expectNoSidewaysScroll(page);
	await untagged.getByRole('link').click();
	await expect(page).toHaveURL('/dienst/104');

	await chooseScenario(page, 'healthy');
	await page.goto('/netzwerk');
	await expect(page.getByRole('region', { name: 'Hosts' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Keine IP ist doppelt vergeben' })).toBeVisible();
	await expect(page.getByText('doppelt', { exact: true })).toHaveCount(0);
});
