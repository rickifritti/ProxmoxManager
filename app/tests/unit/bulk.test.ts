import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Language } from '../../src/lib/i18n/index.ts';
import { withLanguage } from '../../src/lib/server/language.ts';
import { openDatabase } from '../../src/lib/server/db/index.ts';
import { getSkippedVersion } from '../../src/lib/server/db/settings.ts';
import { createDemoHelper, demoReleases } from '../../src/lib/server/helper/demo.ts';
import { HelperError, type HelperSource } from '../../src/lib/server/helper/source.ts';
import { createDemoSource, type DemoHost, type DemoScenario } from '../../src/lib/server/proxmox/demo.ts';
import { ProxmoxError } from '../../src/lib/server/proxmox/source.ts';
import { createBulk, type Bulk, type BulkTarget } from '../../src/lib/server/services/bulk.ts';
import { dueForCleanup, tidyUp } from '../../src/lib/server/services/cleanup.ts';
import { parseBulk, parseDays } from '../../src/lib/server/services/input.ts';
import { Refused } from '../../src/lib/server/services/power.ts';
import { createDemoReleases } from '../../src/lib/server/services/releases.ts';
import { createUpdates, type Updates } from '../../src/lib/server/services/updates.ts';
import type { BackupChoice, Job, OnError } from '../../src/lib/types.ts';
import { outcomeOf } from '../../src/lib/schedule-axis.ts';
import { planText, resultText, runShare, stepState } from '../../src/lib/updates.ts';

let scenario: DemoScenario;
let db: DatabaseSync;
let host: DemoHost;
let helper: HelperSource;
let updates: Updates;
let bulk: Bulk;

const guest = async (vmid: number) => (await host.overview()).guests.find((entry) => entry.vmid === vmid)!;
const lookup = async (vmid: number): Promise<BulkTarget> => {
	const found = await guest(vmid);
	if (!found) throw new Refused('weg');
	const { noSnapshot } = await host.config(found);
	return { guest: found, busy: false, options: { noSnapshot, storage: 'backup-nas', checkUrl: 'http://192.168.1.20/' } };
};
const newUpdates = () => createUpdates({ helper, releases: createDemoReleases(demoReleases), db, ownVmid: 100, jobsTtl: 0 });
const newBulk = (change: Partial<Parameters<typeof createBulk>[0]> = {}) => createBulk({ db, updates, lookup, ...change });

beforeEach(() => {
	scenario = 'healthy';
	db = openDatabase(':memory:');
	host = createDemoSource(() => scenario, 500);
	helper = createDemoHelper(host, () => scenario, 500);
	updates = newUpdates();
	bulk = newBulk();
});

type Pick = number | [number, BackupChoice];
const start = (picks: Pick[], onError: OnError = 'continue') =>
	bulk.start(
		picks.map((pick) => (typeof pick === 'number' ? { vmid: pick, title: `T${pick}`, choice: 'none' as const } : { vmid: pick[0], title: `T${pick[0]}`, choice: pick[1] })),
		onError
	);
const pause = () => new Promise((resolve) => setTimeout(resolve, 2));
async function until(done: () => boolean) {
	for (let i = 0; i < 3000 && !done(); i++) {
		await bulk.step();
		await pause();
	}
	expect(done()).toBe(true);
}
const states = () => bulk.latest()!.items.map((item) => item.state);
const toEnd = () => until(() => bulk.latest()!.endedAt !== null);

describe('Warteschlange', () => {
	it('merkt sich Gründe ohne Sprache', async () => {
		start([[202, 'snapshot'], 302]);
		await toEnd();
		const titles = (id: Language) => withLanguage(id, () => bulk.latest()!.items.map(({ problem }) => problem?.title));
		expect(titles('en')).toEqual(['Not possible', 'The service is locked right now']);
		expect(titles('de')).toEqual(['Nicht möglich', 'Der Dienst ist gerade gesperrt']);
	});
	it('läuft mit Erfolg, Fehler, „braucht Eingabe“ und Bind-Mount durch', async () => {
		start([[203, 'snapshot'], [105, 'snapshot'], [102, 'none'], [104, 'backup'], [202, 'snapshot'], [302, 'none']]);
		await toEnd();
		const run = bulk.latest()!;
		expect(states()).toEqual(['done', 'failed', 'needs_input', 'done', 'skipped', 'skipped']);
		expect(run.items[0]).toMatchObject({ change: { from: '3.6.1', to: '3.8.0' }, problem: null });
		expect(run.items[4]?.problem?.hint).toContain('Snapshot ist hier nicht möglich');
		expect(run.items[5]?.problem?.title).toBe('Der Dienst ist gerade gesperrt');
		expect(resultText(run.items)).toBe('2 aktualisiert, 2 übersprungen, 1 manuell zu aktualisieren, 1 fehlgeschlagen');
		expect(await bulk.step()).toBe(false);
	});
	it('aktualisiert das OS, mit eigenem Snapshot und ohne die App anzufassen', async () => {
		const spy = vi.spyOn(helper, 'start');
		bulk.start([105, 101, 203].map((vmid) => ({ vmid, title: `T${vmid}`, choice: 'snapshot' as const })), 'continue', null, 'os');
		await toEnd();
		const run = bulk.latest()!;
		expect(run.kind).toBe('os');
		expect(states()).toEqual(['done', 'skipped', 'done']);
		expect(run.items[0]).toMatchObject({ packages: 14, restarted: true, change: null });
		expect(run.items[2]).toMatchObject({ packages: 6, restarted: false });
		for (const [, order] of spy.mock.calls) expect(order).toMatchObject({ type: 'update', kind: 'os' });
		const [job] = (await updates.fetchJobs('pve-1')).filter((entry) => entry.vmid === 105);
		expect(job).toMatchObject({ kind: 'os', changes: [] });
		expect(job!.snapshot).toMatch(/^vor-os-update-/);
	});
	it('hält nicht an, wenn nur eine Paketquelle fehlt', async () => {
		bulk.start([303, 203].map((vmid) => ({ vmid, title: `T${vmid}`, choice: 'none' as const })), 'stop', null, 'os');
		await toEnd();
		const { items } = bulk.latest()!;
		expect(states()).toEqual(['done', 'done']);
		expect(items.map(({ problem }) => problem?.title)).toEqual(['Eine Paketquelle braucht deine Zustimmung', undefined]);
		expect(outcomeOf(items)).toBe('partly');
		expect(outcomeOf(items.slice(1))).toBe('ok');
	});
	it('nennt den Schritt des laufenden Containers, und nur dort', async () => {
		start([[203, 'snapshot'], 103]);
		const seen = new Set<string>();
		let share = 0;
		await until(() => {
			const run = bulk.latest()!;
			for (const item of run.items) {
				if (item.step) {
					expect(item.state).toBe('running');
					seen.add(item.step);
				}
			}
			// The bar never goes back.
			expect(runShare(run)).toBeGreaterThanOrEqual(share);
			share = runShare(run);
			return run.endedAt !== null;
		});
		expect([...seen]).toEqual(expect.arrayContaining(['update']));
		expect(share).toBe(1);
	});
	it('zeigt beim automatischen Zurückrollen, was geklappt hat', () => {
		const job = { type: 'update', kind: 'app', step: 'rollback', state: 'running', error: null } as const;
		expect([stepState(job, 'update'), stepState(job, 'verify'), stepState(job, 'rollback')]).toEqual(['done', 'failed', 'now']);
		expect(stepState({ ...job, state: 'failed', error: 'rolled_back' }, 'rollback')).toBe('done');
		expect(stepState({ ...job, state: 'failed', error: 'rolled_back_down' }, 'rollback')).toBe('failed');
	});
	it('rollt automatisch zurück, merkt sich die Version und sagt, was los ist', async () => {
		const spy = vi.spyOn(helper, 'start');
		const picks = [[105, 'snapshot', '12.3.1'], [102, 'snapshot', '2.13.5'], [203, 'backup', '3.8.0']] as const;
		bulk.start(picks.map(([vmid, choice, target]) => ({ vmid, title: `T${vmid}`, choice, target })), 'continue', 'plan', 'app', true);
		await toEnd();
		const run = bulk.latest()!;
		expect(states()).toEqual(['rolled_back', 'needs_input', 'done']);
		expect(run.items[0]).toMatchObject({ change: null, problem: { title: 'Update fehlgeschlagen, alte Version läuft wieder' } });
		expect(run.items[1]?.problem?.hint).toContain('Der Dienst läuft trotzdem');
		expect(resultText(run.items)).toBe('1 aktualisiert, 1 manuell zu aktualisieren, 1 zurückgerollt');
		expect(getSkippedVersion(db, 105)).toBe('12.3.1');
		expect(getSkippedVersion(db, 102)).toBeNull();
		// Without a snapshot there is nothing to go back to.
		expect(spy.mock.calls.map(([, order]) => 'autoRollback' in order)).toEqual([true, true, false]);
	});
	it('hält nach dem Zurückrollen an, wenn der Zeitplan das bei Fehlern will', async () => {
		bulk.start([105, 203].map((vmid) => ({ vmid, title: `T${vmid}`, choice: 'snapshot' as const })), 'stop', 'plan', 'app', true);
		await toEnd();
		expect(states()).toEqual(['rolled_back', 'skipped']);
	});
	it('aktualisiert mit einem zu alten Agent nicht ohne das Zurückrollen', async () => {
		vi.spyOn(helper, 'start').mockRejectedValue(new HelperError('refused', '400 invalid json', 'invalid'));
		bulk.start([{ vmid: 203, title: 'T203', choice: 'snapshot' }], 'continue', 'plan', 'app', true);
		await toEnd();
		expect(bulk.latest()!.items[0]).toMatchObject({ state: 'skipped', problem: { title: 'Der Update Agent ist zu alt' } });
	});
	it('arbeitet im ganzen Cluster immer nur an einem Container', async () => {
		start([203, 103, 303, 105]);
		let most = 0;
		await until(() => {
			most = Math.max(most, states().filter((state) => state === 'running').length);
			return bulk.latest()!.endedAt !== null;
		});
		expect(most).toBe(1);
		const jobs = (await Promise.all(['pve-1', 'pve-2', 'pve-3'].map((node) => helper.jobs(node)))).flat();
		expect(jobs.filter((job) => job.ref)).toHaveLength(4);
	});
	it('hält auf Wunsch nach einem Fehler an, aber nicht bei „braucht Eingabe“', async () => {
		start([102, 105, 203], 'stop');
		await toEnd();
		expect(states()).toEqual(['needs_input', 'failed', 'skipped']);
		expect(bulk.latest()!.items[2]?.problem?.title).toBe('Nicht mehr gestartet');
	});
	it('beendet beim Abbrechen den laufenden Container und startet keinen weiteren', async () => {
		start([203, 103]);
		await until(() => states()[0] === 'running');
		bulk.cancel();
		await toEnd();
		expect(states()).toEqual(['done', 'skipped']);
	});
	it('prüft den Thin-Pool vor jedem Container neu', async () => {
		start([203, 205]);
		await until(() => states()[0] === 'done');
		scenario = 'problems';
		await toEnd();
		expect(states()).toEqual(['done', 'skipped']);
		expect(bulk.latest()!.items[1]?.problem?.title).toContain('Zu wenig Speicher');
	});
	it('fasst den eigenen Container nie an', async () => {
		const spy = vi.spyOn(helper, 'start');
		start([100]);
		await toEnd();
		expect(states()).toEqual(['skipped']);
		await expect(updates.send('pve-1', { type: 'cleanup', vmid: 100, job: 'x' })).rejects.toThrow(Refused);
		expect(spy).not.toHaveBeenCalled();
	});
	it('erlaubt nur einen Lauf zur gleichen Zeit', async () => {
		start([203]);
		expect(() => start([103])).toThrow(Refused);
		await toEnd();
		start([103]);
		expect(bulk.latest()!.items).toHaveLength(1);
		await toEnd();
		bulk.dismiss();
		expect(bulk.latest()).toBeNull();
	});
	it('wartet, wenn auf dem Host schon etwas läuft', async () => {
		await helper.start('pve-2', { type: 'update', vmid: 205, backup: 'none', poolLimit: 85 });
		start([203]);
		await bulk.step();
		expect(states()).toEqual(['waiting']);
		expect(bulk.latest()!.note).toContain('wartet');
		await toEnd();
		expect(states()).toEqual(['done']);
	});
});

describe('Neustart und Ausfälle', () => {
	it('macht nach einem Neustart der App weiter, ohne etwas doppelt zu starten', async () => {
		start([203, 103]);
		await until(() => states()[0] === 'running');
		updates = newUpdates();
		bulk = newBulk();
		await toEnd();
		expect(states()).toEqual(['done', 'done']);
		expect((await helper.jobs('pve-2')).filter((job) => job.vmid === 203)).toHaveLength(1);
	});
	it.each([
		['angekommen', true],
		['nicht angekommen', false]
	])('klärt einen Auftrag mit unklarem Ausgang: %s', async (_name, arrives) => {
		const original = helper.start.bind(helper);
		vi.spyOn(helper, 'start').mockImplementationOnce(async (node, order) => {
			if (arrives) await original(node, order);
			throw new HelperError('other', 'keine rechtzeitige Antwort', null, true);
		});
		start([203]);
		await toEnd();
		expect(states()).toEqual(['done']);
		expect((await helper.jobs('pve-2')).filter((job) => job.vmid === 203)).toHaveLength(1);
	});
	it('startet nichts Neues, solange der Agent schweigt, und gibt erst nach dem Abbrechen auf', async () => {
		bulk = newBulk({ patienceMs: 0 });
		start([203, 103]);
		await until(() => states()[0] === 'running');
		const spy = vi.spyOn(helper, 'jobs').mockRejectedValue(new HelperError('unreachable', 'weg'));
		for (let i = 0; i < 5; i++) await bulk.step();
		expect(states()).toEqual(['running', 'waiting']);
		expect(bulk.latest()!.note).toContain('Die Warteschlange wartet');
		bulk.cancel();
		await toEnd();
		expect(states()).toEqual(['interrupted', 'skipped']);
		spy.mockRestore();
	});
	it('übersteht kurze Aussetzer und überspringt nach langen', async () => {
		const jobs = vi.spyOn(helper, 'jobs').mockRejectedValueOnce(new HelperError('unreachable', 'weg'));
		start([203]);
		await toEnd();
		expect(states()).toEqual(['done']);
		jobs.mockRestore();

		bulk = newBulk({ patienceMs: 0, lookup: () => Promise.reject(new ProxmoxError('unreachable', 'weg')) });
		start([203]);
		await toEnd();
		expect(states()).toEqual(['skipped']);
	});
});

const NOW = 1_000_000_000;
const DAY = 86_400;
const update = (id: string, daysAgo: number, change: Partial<Job> = {}): Job => ({
	id, node: 'a', type: 'update', kind: 'app', ref: null, target: null, vmid: 101, backup: 'snapshot', state: 'done', step: 'verify', error: null,
	detail: null, snapshot: `snap-${id}`, snapshotDeleted: false, backedUp: false, rolledBack: false, noRollback: null, verified: null, changes: [],
	rebootRequired: false, packages: 0, restarted: false, startedAt: NOW - daysAgo * DAY, endedAt: NOW - daysAgo * DAY, problem: null, ...change
});
const due = (jobs: Job[], names: string[]) => dueForCleanup(jobs, names.map((name) => ({ name })), 7, NOW).map((job) => job.id);

describe('Aufräumen', () => {
	it('behält den neuesten Snapshot bis zum Ablauf', () => {
		expect(due([update('a', 6.9)], ['snap-a'])).toEqual([]);
		expect(due([update('a', 7)], ['snap-a'])).toEqual(['a']);
		expect(due([update('a', 1), update('b', 2), update('c', 3)], ['snap-a', 'snap-b', 'snap-c'])).toEqual(['b', 'c']);
	});
	it('fasst nur an, was der Agent selbst angelegt hat', () => {
		const jobs = [update('a', 30, { snapshot: null }), update('b', 30, { snapshotDeleted: true }), update('c', 30, { type: 'rollback' })];
		expect(due(jobs, ['snap-b', 'von-hand', 'vor-update-20200101-0000'])).toEqual([]);
	});
	it('löscht den letzten vorhandenen nicht, nur weil ein neuerer von Hand gelöscht wurde', () => {
		expect(due([update('a', 1), update('b', 2)], ['snap-b'])).toEqual(['a']);
	});
	it('versucht es nach einem Fehler erst später wieder', () => {
		const tried = (hoursAgo: number) => update('x', 0, { type: 'cleanup', target: 'a', state: 'failed', snapshot: 'snap-a', endedAt: NOW - hoursAgo * 3600 });
		expect(due([tried(1), update('a', 9)], ['snap-a'])).toEqual([]);
		expect(due([tried(7), update('a', 9)], ['snap-a'])).toEqual(['a']);
	});
	it('räumt nach zwei Updates auf und lässt Snapshots von Hand stehen', async () => {
		const deps = { updates, snapshots: host.snapshots, ownVmid: 100 };
		const names = async () => (await host.snapshots(await guest(103))).map((s) => s.name);
		const { guests } = await host.overview();
		const idle = () => vi.waitFor(async () => expect((await updates.fetchJobs('pve-1')).every((job) => job.state !== 'running')).toBe(true), 3000);
		for (const at of ['2026-12-20T10:00:00', '2026-12-21T10:00:00']) {
			vi.useFakeTimers({ now: new Date(at), toFake: ['Date'] });
			await helper.start('pve-1', { type: 'update', vmid: 103, backup: 'snapshot', poolLimit: 85 });
			await idle();
		}
		expect(await names()).toHaveLength(3);
		expect(await tidyUp(deps, guests, 7)).toBe(true);
		await idle();
		expect(await names()).toEqual(['vor-update-20261221-1000', 'debian-12']);
		expect(await tidyUp(deps, guests, 7)).toBe(false);

		vi.setSystemTime(new Date('2026-12-29T10:00:00'));
		await tidyUp(deps, guests, 7);
		await idle();
		expect(await names()).toEqual(['debian-12']);
		vi.useRealTimers();
	});
});

describe('Eingaben und Texte', () => {
	const form = (entries: [string, string][]) => {
		const data = new FormData();
		for (const [key, value] of entries) data.append(key, value);
		return data;
	};
	it('liest Auswahl und Sicherung', () => {
		const ok = parseBulk(form([['kind', 'app'], ['vmid', '101'], ['vmid', '101'], ['vmid', '203'], ['backup-101', 'none'], ['backup-203', 'backup'], ['backup-999', 'x'], ['onError', 'stop']]));
		expect(ok).toEqual({ ok: true, value: { kind: 'app', picks: [{ vmid: 101, choice: 'none' }, { vmid: 203, choice: 'backup' }], onError: 'stop' } });
	});
	it.each<[string, string][]>([
		[['onError', 'stop']],
		[['vmid', '101'], ['onError', 'stop']],
		[['vmid', '101'], ['backup-101', 'vielleicht'], ['onError', 'stop']],
		[['vmid', '101'], ['backup-101', 'none']],
		[['vmid', '1; reboot'], ['backup-1; reboot', 'none'], ['onError', 'stop']]
	])('lehnt Unvollständiges ab (%#)', (...entries) => expect(parseBulk(form([['kind', 'app'], ...entries])).ok).toBe(false));
	it('verlangt, dass klar ist, was aktualisiert wird', () => {
		const rest: [string, string][] = [['vmid', '101'], ['backup-101', 'none'], ['onError', 'stop']];
		expect(parseBulk(form(rest)).ok).toBe(false);
		expect(parseBulk(form([['kind', 'alles'], ...rest])).ok).toBe(false);
		expect(parseBulk(form([['kind', 'os'], ...rest]))).toMatchObject({ ok: true, value: { kind: 'os' } });
	});
	it.each([['7', true], ['90', true], ['0', false], ['91', false], ['', false], ['-1', false], ['1e1', false]])('Tage „%s“: %s', (raw, ok) =>
		expect(parseDays(form([['snapshotDays', raw]]), 'snapshotDays').ok).toBe(ok));
	it('fasst die Auswahl zusammen', () => {
		expect(planText(['snapshot', 'none', 'backup', 'snapshot'])).toBe('4 Updates, 2 mit Snapshot, 1 mit Backup, 1 ohne Sicherung');
		expect(planText(['none'])).toBe('1 Update, 1 ohne Sicherung');
	});
});
