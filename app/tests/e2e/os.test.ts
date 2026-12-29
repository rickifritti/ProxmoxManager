import { expect, test, type Page } from '@playwright/test';
import { chooseScenario, expectNoSidewaysScroll, login, watchConsole } from './helpers.ts';

watchConsole();

async function open(page: Page) {
	await login(page, 'problems');
	await chooseScenario(page, 'healthy');
	await page.goto('/updates');
	await page.getByRole('navigation', { name: 'Art der Updates' }).getByRole('link', { name: /OS/ }).click();
	await expect(page.getByRole('heading', { name: 'OS-Updates verfügbar' })).toBeVisible();
}

test('Reiter trennen Apps und OS', async ({ page }) => {
	await login(page, 'problems');
	await chooseScenario(page, 'healthy');
	await page.goto('/updates');
	await page.getByRole('checkbox', { name: /Mealie/ }).check();
	await expect(page.getByText('1 Update, 1 mit Snapshot')).toBeVisible();
	await page.getByRole('link', { name: 'OS · 5' }).click();
	await expect(page.getByRole('button', { name: 'Jetzt aktualisieren' })).toHaveCount(0);
	await expect(page.getByText('Debian 13 · 14 Pakete, davon 3 Sicherheitsupdates')).toBeVisible();
	await expect(page.getByText('Dabei sind auch Pakete aus anderen Quellen: grafana')).toBeVisible();
	await expect(page.getByRole('region', { name: 'OS ist aktuell' }).getByRole('link', { name: 'Jellyfin' })).toBeVisible();
	await expect(page.getByText('Nicht alle Paketquellen des Containers haben geantwortet.')).toBeVisible();
	await page.getByRole('button', { name: 'Alle auswählen' }).click();
	await expect(page.getByText('5 OS-Updates, 3 mit Snapshot, 2 mit Backup')).toBeVisible();
	await expect(page.getByText('Mindestens eine Platte des Containers liegt auf einem Speicher, der keine Snapshots kann.')).toBeVisible();
	await expect(page.getByLabel('FreshRSS vorher sichern').getByRole('option', { name: 'Snapshot' })).toBeDisabled();
	await expect(page.getByText('Nicht im Backup: /opt/freshrss/data (mp0)')).toBeVisible();
	await expectNoSidewaysScroll(page);
	await page.getByText(/^OS-Updates nicht möglich/).click();
	await expect(page.getByText('Das ist bisher nur mit Debian und Ubuntu möglich.')).toBeVisible();
});

async function setExpertView(page: Page, on: boolean) {
	await page.goto('/einstellungen');
	await page.getByRole('checkbox', { name: /Profi-Ansicht/ }).setChecked(on);
	await page.reload();
	await expect(page.getByRole('checkbox', { name: /Profi-Ansicht/ })).toBeChecked({ checked: on });
	await page.goto('/updates?art=os');
	await expect(page.getByRole('heading', { name: 'OS-Updates verfügbar' })).toBeVisible();
}

test('Profi-Ansicht zeigt die geschlossenen Lücken', async ({ page }) => {
	await open(page);
	await expect(page.getByText(/Lücken, höchster Score/)).toHaveCount(0);
	await setExpertView(page, true);
	await expect(page.getByText('Schließt 11 Lücken, höchster Score 9,8. Bei 1 Paket unbekannt')).toBeVisible();
	await expect(page.getByText('Schließt keine bekannten Lücken')).toBeVisible();
	await page.getByLabel('Grafana: Pakete und Lücken').click();
	const sudo = page.getByRole('listitem').filter({ has: page.getByRole('link', { name: 'CVE-2025-32463' }) }).last();
	await expect(sudo).toContainText('7,8 Hoch');
	await expect(sudo).toContainText('Wird schon ausgenutzt');
	await expect(page.getByRole('link', { name: 'CVE-2025-32463' })).toHaveAttribute('href', 'https://security-tracker.debian.org/tracker/CVE-2025-32463');
	await page.getByLabel('FreshRSS: Pakete und Lücken').click();
	await expect(page.getByText('php8.4', { exact: true })).toBeVisible();
	await expect(page.getByText('Schließt 15 Lücken, höchster Score 9,3')).toBeVisible();
	const php = page.getByRole('listitem').filter({ has: page.getByRole('link', { name: 'CVE-2026-151070' }) }).last();
	await expect(php).toContainText('9,3 Kritisch');
	await expect(page.getByRole('link', { name: 'CVE-2026-151070' })).toHaveAttribute('href', 'https://nvd.nist.gov/vuln/detail/CVE-2026-151070');
	await expectNoSidewaysScroll(page);
	// The same for the updates of the apps
	await page.goto('/updates');
	await expect(page.getByText('Schließt 2 Lücken, höchster Score 7,2')).toBeVisible();
	await page.getByLabel('Paperless: Lücken').click();
	await expect(page.getByRole('link', { name: 'GHSA-24x5-wp64-9fcc' })).toBeVisible();
	await page.getByLabel('Nginx Proxy Manager: Lücken').click();
	await expect(page.getByText('Dieses Projekt hat auf GitHub noch keine Sicherheitsmeldungen veröffentlicht.')).toBeVisible();
	await expectNoSidewaysScroll(page);
	await chooseScenario(page, 'old-helper');
	await page.goto('/updates?art=os');
	await expect(page.getByText('Für die Lücken ist der Update Agent zu alt.').first()).toBeVisible();
	await chooseScenario(page, 'healthy');
	await setExpertView(page, false);
	await expect(page.getByText(/Lücken, höchster Score/)).toHaveCount(0);
});

test('Der eigene Container wird nur angezeigt', async ({ page }) => {
	await open(page);
	const own = page.getByRole('region', { name: 'ProxmoxManager', exact: true });
	await expect(own).toContainText('Debian 13 · 6 Pakete, davon 2 Sicherheitsupdates');
	await expect(own).toContainText('Manuelles Update nötig');
	await expect(own.getByRole('checkbox')).toHaveCount(0);
	await own.getByText('So aktualisierst du ihn').click();
	await expect(own.getByRole('region', { name: 'Befehl für die OS-Updates dieses Containers' })).toHaveText('apt update && apt upgrade');
	await page.getByText(/^OS-Updates nicht möglich/).click();
	await expect(page.getByText('Hier läuft ProxmoxManager selbst.')).toHaveCount(0);
	await expectNoSidewaysScroll(page);
	await own.getByRole('link', { name: /ProxmoxManager/i }).click();
	await expect(page.getByText('OS-Updates sind verfügbar.')).toBeVisible();
	await expect(page.getByRole('button', { name: 'OS aktualisieren' })).toHaveCount(0);
	await expectNoSidewaysScroll(page);
});

test('Profi-Ansicht zeigt die Lücken auch beim eigenen Container', async ({ page }) => {
	await open(page);
	const own = page.getByRole('region', { name: 'ProxmoxManager', exact: true });
	await expect(own.getByText(/Lücken/)).toHaveCount(0);
	await setExpertView(page, true);
	await expect(own).toContainText('Schließt 9 Lücken, höchster Score 9,8');
	await own.getByLabel(/Pakete und Lücken$/).click();
	await expect(own).toContainText('3.5.1-1 → 3.5.4-1~deb13u2');
	await expect(own.getByRole('link', { name: 'CVE-2025-15467' })).toBeVisible();
	await expect(own).toContainText('Manuelles Update nötig');
	await expectNoSidewaysScroll(page);
	await setExpertView(page, false);
	await expect(own.getByText(/Lücken/)).toHaveCount(0);
});

test('Proxmox-Hosts stehen unten, nur zum Ansehen', async ({ page }) => {
	await open(page);
	const hosts = page.getByRole('region', { name: 'Proxmox-Hosts' });
	const row = (name: string) => hosts.getByRole('listitem').filter({ hasText: name });
	await expect(row('pve-1')).toContainText('Manuelles Update nötig');
	await expect(row('pve-1')).toContainText(/Debian 13 · 18 Pakete, davon 5 Sicherheitsupdates/);
	await expect(row('pve-1')).toContainText('Das Update enthält einen neuen Kernel.');
	await expect(row('pve-2')).toContainText('Neustart offen');
	await expect(row('pve-3')).toContainText('Nicht alle Paketquellen des Hosts haben geantwortet.');
	await expect(row('pve-3')).toContainText('No-Subscription');
	await expect(hosts.getByRole('checkbox')).toHaveCount(0);
	await expect(hosts.getByText(/Lücken/)).toHaveCount(0);
	await hosts.getByText('So aktualisierst du einen Host').click();
	await expect(hosts.getByRole('region', { name: 'Befehl zum Aktualisieren des Hosts' })).toHaveText('apt update && apt full-upgrade');
	await expectNoSidewaysScroll(page);
	await page.getByRole('link', { name: /^Apps/ }).click();
	await expect(hosts).toHaveCount(0);

	await setExpertView(page, true);
	await expect(row('pve-1')).toContainText('Schließt 11 Lücken, höchster Score 9,8. Bei 5 Paketen unbekannt');
	await expect(row('pve-1')).toContainText('1 wird schon ausgenutzt');
	await expectNoSidewaysScroll(page);
	await setExpertView(page, false);
	await chooseScenario(page, 'old-helper');
	await page.goto('/updates?art=os');
	await expect(row('pve-2')).toContainText('Dafür ist der Update Agent zu alt.');
	await expect(row('pve-3')).toContainText('Dafür fehlt der Update Agent auf dem Host.');
	await chooseScenario(page, 'node-offline');
	await page.goto('/updates?art=os');
	await expect(row('pve-3')).toContainText('Der Host ist offline.');
	await chooseScenario(page, 'healthy');
});

test('OS-Update eines Containers, danach zurückrollen', async ({ page }) => {
	test.setTimeout(90_000);
	await open(page);
	await page.getByRole('checkbox', { name: /Grafana/ }).check();
	await page.getByRole('button', { name: 'Jetzt aktualisieren' }).click();
	const result = page.getByRole('region', { name: 'Letzter Lauf' });
	await expect(page).toHaveURL(/art=os/);
	await expect(result).toContainText('14 Pakete aktualisiert, Container neu gestartet', { timeout: 45_000 });
	await expectNoSidewaysScroll(page);
	await page.goto('/backups');
	const snapshots = page.getByRole('region', { name: 'Snapshots von Updates' });
	await expect(snapshots).toContainText('vor dem OS-Update');
	await snapshots.getByRole('link', { name: 'Grafana' }).click();
	const panel = page.locator('#update');
	await expect(panel).toContainText('OS aktuell, Debian 13');
	await expect(panel).toContainText('OS-Update ·');
	await panel.getByRole('button', { name: /Zurückrollen/ }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Zurückrollen' }).click();
	await expect(panel).toContainText('Zurückgerollt', { timeout: 20_000 });
	await expect(panel).toContainText('OS-Updates sind verfügbar.');
});

test('Eine Paketquelle braucht Zustimmung', async ({ page }) => {
	await open(page);
	await page.goto('/dienst/303');
	const panel = page.locator('#update');
	await panel.getByText('Nichts', { exact: true }).click();
	await panel.getByRole('button', { name: 'OS aktualisieren' }).click();
	const last = panel.getByRole('group', { name: 'Letzter Lauf' });
	await expect(last).toContainText('Eine Paketquelle braucht deine Zustimmung', { timeout: 30_000 });
	await expect(last).toContainText('pakete.example.org');
	await expect(last).toContainText('apt update --allow-releaseinfo-change-label');
	await expect(last.locator('.text-warn')).toHaveCount(1);
	await expect(last.locator('.text-bad')).toHaveCount(0);
	await expect(panel).toContainText('Eine Paketquelle des Containers braucht deine Zustimmung.');
	await expectNoSidewaysScroll(page);
	await page.goto('/');
	await expect(page.getByText(/Eine Paketquelle braucht deine Zustimmung/).first()).toBeVisible();
});

test('Eigener Zeitplan für das OS', async ({ page }) => {
	test.setTimeout(90_000);
	await open(page);
	await page.goto('/zeitplaene');
	await page.getByRole('button', { name: 'Neuer Zeitplan' }).click();
	const form = page.getByRole('region', { name: 'Neuer Zeitplan' });
	await form.getByText('OS', { exact: true }).click();
	await form.getByText('Täglich').click();
	await form.getByLabel('Uhrzeit').fill('02:15');
	await form.getByLabel('Nur bestimmte Container').check();
	await expect(form.getByRole('checkbox', { name: /AdGuard/ })).toHaveCount(0);
	await form.getByRole('checkbox', { name: /Mealie/ }).check();
	await form.getByText('Nichts', { exact: true }).click();
	await expect(form).toContainText('lässt sich der alte Stand nicht wiederherstellen');
	await form.getByRole('button', { name: 'Speichern' }).click();
	const entry = page.getByRole('list', { name: 'Zeitpläne' }).getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Jeden Tag, 02:15' }) });
	await expect(entry).toContainText('OS');
	await expect(entry).toContainText('Mealie');
	await expect(entry).toContainText('Ohne Sicherung');
	await entry.getByRole('button', { name: 'Jetzt ausführen' }).click();
	await expect(entry).toContainText('1 aktualisiert', { timeout: 60_000 });
	await expectNoSidewaysScroll(page);
	await page.goto('/');
	await page.getByRole('link', { name: /Geplante OS-Updates: 1 aktualisiert/ }).click();
	await expect(page.getByRole('region', { name: 'Letzter Lauf' })).toContainText('6 Pakete aktualisiert');
	await page.goto('/dienst/203');
	await expect(page.locator('#update')).toContainText('Ohne Sicherung aktualisiert.');
});
