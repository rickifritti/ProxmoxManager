import { beforeEach, describe, expect, it, vi } from 'vitest';
import { backupDays, backupNights, backupReason, backupText, forecastText } from '../../src/lib/backups.ts';
import { openDatabase } from '../../src/lib/server/db/index.ts';
import { createDemoSource, type DemoScenario } from '../../src/lib/server/proxmox/demo.ts';
import { ProxmoxError } from '../../src/lib/server/proxmox/source.ts';
import { backupAttention, createBackups, judge, parseBackupLog, readOutcome, type History } from '../../src/lib/server/services/backups.ts';
import { forecast } from '../../src/lib/server/services/forecast.ts';
import { parseDays } from '../../src/lib/server/services/input.ts';
import type { BackupInfo, Task } from '../../src/lib/types.ts';

const DAY = 86_400;
const now = Math.floor(Date.now() / 1000);
const task = (change: Partial<Task> = {}): Task => ({
	upid: 'U1', node: 'a', type: 'vzdump', vmid: null, user: 'root@pam', startedAt: now - 700, endedAt: now - 100, state: 'ok', result: 'OK', ...change
});

/** Wording as in PVE/VZDump.pm */
const end = Date.UTC(2026, 11, 22, 2, 30, 2) / 1000;
const times = { startedAt: end - 1802, endedAt: end };
const log = [
	'INFO: starting new backup job: vzdump 101 102 103 --storage nas',
	'INFO: Starting Backup of VM 101 (lxc)',
	'INFO: Backup started at 2026-12-22 03:00:01',
	'INFO: status = running',
	'INFO: Finished Backup of VM 101 (00:10:00)',
	'INFO: Backup finished at 2026-12-22 03:10:01',
	'INFO: Starting Backup of VM 102 (qemu)',
	'INFO: Backup started at 2026-12-22 03:10:01',
	'ERROR: Backup of VM 102 failed - command failed: exit code 2',
	'INFO: Failed at 2026-12-22 03:20:00',
	'INFO: Starting Backup of VM 103 (lxc)',
	'INFO: Backup started at 2026-12-22 03:20:00',
	'INFO: Finished Backup of VM 103 (00:10:00)',
	'INFO: Backup finished at 2026-12-22 03:30:00',
	'INFO: Backup job finished with errors',
	'TASK ERROR: job errors'
];

describe('Protokoll eines Backup-Laufs', () => {
	it('trennt die Dienste und rechnet die Uhr des Hosts um', () => {
		expect(parseBackupLog(log, times)).toEqual([
			{ vmid: 101, ok: true, error: null, at: end - 1201 },
			{ vmid: 102, ok: false, error: 'command failed: exit code 2', at: end - 602 },
			{ vmid: 103, ok: true, error: null, at: end - 2 }
		]);
	});
	it('wertet ein abgebrochenes Backup nicht als Erfolg', () => {
		// Stopped hours later: the clock is then taken from the start.
		const endedAt = end + 5 * 3600;
		expect(parseBackupLog(log.slice(0, 8), { ...times, endedAt })).toMatchObject([
			{ vmid: 101, ok: true, at: end - 1201 }, { vmid: 102, ok: false, at: endedAt }
		]);
	});
	it('lässt sich nicht von Text im Protokoll täuschen', () => {
		expect(parseBackupLog(['INFO: note: INFO: Finished Backup of VM 101 (00:00:01)', 'Finished Backup of VM 102 (1)'], times)).toEqual([]);
	});
	it('erkennt, dass ein Auftrag gar nicht begonnen hat', () => {
		const error = "could not activate storage 'nas'";
		const failed = { state: 'failed', result: error } as const;
		expect(readOutcome(task(failed), [`TASK ERROR: ${error}`])).toEqual({ results: [], error });
		expect(readOutcome(task({ ...failed, vmid: 101 }), [])).toMatchObject({ results: [{ vmid: 101, ok: false, error }], error: null });
		// The log is gone, but guests had been reached.
		expect(readOutcome(task({ state: 'failed', result: 'job errors' }), [])).toEqual({ results: [], error: null });
		expect(readOutcome(task({ vmid: 101, state: 'warnings', result: 'WARNINGS: 1' }), [])).toMatchObject({ results: [{ ok: true }] });
	});
});

describe('Ampel', () => {
	const rules = { days: 7, exempt: false, complete: true, unreadable: false, running: false, now };
	const empty: History = { backup: null, lastSuccess: null, missing: false, snapshot: null, created: 0 };
	const success = (age: number): History => ({ ...empty, backup: { at: now - age, ok: true, error: null }, lastSuccess: now - age });
	const tone = (history: History, change: Partial<typeof rules> = {}) => judge(history, { ...rules, ...change }).tone;

	it('ist nur mit einem frischen, erfolgreichen Backup grün', () => {
		expect(tone(success(DAY))).toBe('good');
		expect(tone(success(7 * DAY + 3600))).toBe('good');
		expect(tone(success(8 * DAY))).toBe('warn');
		expect(tone(success(3 * DAY), { days: 2 })).toBe('warn');
		expect(tone(empty)).toBe('warn');
		expect(tone({ ...empty, snapshot: { at: now, ok: true, error: null } })).toBe('warn');
	});
	it('ist rot, wenn der letzte Versuch gescheitert ist, auch wenn ein älteres da ist', () => {
		const history = { ...success(DAY), backup: { at: now, ok: false, error: 'x' } };
		expect(tone(history)).toBe('bad');
		expect(tone(history, { exempt: true })).toBe('off');
	});
	it('sagt „unbekannt“ statt „kein Backup“, solange etwas ungelesen ist', () => {
		expect(tone(empty, { complete: false })).toBe('unknown');
		expect(tone(empty, { unreadable: true })).toBe('unknown');
		expect(tone(success(DAY), { unreadable: true })).toBe('good');
	});
	it('meldet einen neuen Dienst ohne Backup erst nach 24 Stunden', () => {
		const made = (age: number, change: Partial<History> = {}) => judge({ ...empty, created: now - age, ...change }, rules);
		const fresh = made(3600);
		expect(fresh).toMatchObject({ tone: 'unknown', label: 'Neu angelegt', newUntil: now - 3600 + DAY });
		expect(backupText(fresh)).toContain('erst ab');
		expect(backupAttention([{ vmid: 101, title: 'D' }], { 101: fresh }, [])).toEqual([]);
		expect(made(DAY - 1).tone).toBe('unknown');
		expect(made(DAY)).toMatchObject({ tone: 'warn', label: 'Kein Backup', newUntil: null });
		// Everything that is more than "not yet" counts from the start.
		expect(made(3600, { backup: { at: now, ok: false, error: 'x' } }).tone).toBe('bad');
		expect(made(3600, { backup: { at: now, ok: true, error: null }, missing: true })).toMatchObject({ tone: 'warn', label: 'Datei fehlt' });
		expect(made(3600, { backup: { at: now, ok: true, error: null }, lastSuccess: now })).toMatchObject({ tone: 'good', newUntil: null });
	});
	it('fasst mehrere Dienste auf der Startseite zusammen', () => {
		const info = (change: Partial<BackupInfo>): BackupInfo => ({ ...judge(empty, rules), ...change });
		const services = [101, 102, 103, 104, 105].map((vmid) => ({ vmid, title: `D${vmid}` }));
		const all = Object.fromEntries(services.map(({ vmid }) => [vmid, info({ tone: 'warn' })]));
		expect(backupAttention(services, all, [])).toMatchObject([{ tone: 'warn', title: '5 Dienste ohne aktuelles Backup', text: 'D101, D102, D103 und 2 weitere.', target: { kind: 'backups' }, quiet: { kind: 'noBackup', vmids: [101, 102, 103, 104, 105] } }]);
		expect(backupAttention(services.slice(0, 1), all, [])).toMatchObject([{ title: 'D101: noch kein Backup', target: { kind: 'service', vmid: 101 }, quiet: { kind: 'noBackup', vmids: [101] } }]);
		expect(backupAttention([], {}, [{ node: 'a', at: now, error: 'x' }])).toMatchObject([{ tone: 'bad' }]);
		expect(backupAttention(services, Object.fromEntries(services.map(({ vmid }) => [vmid, info({ tone: 'off' })])), [])).toEqual([]);
	});
	it('erklärt die häufigsten Gründe', () => {
		expect(backupReason('CT is locked (snapshot-delete)')).toContain('gesperrt');
		expect(backupReason('zstd: error 70 : Write error : No space left on device')).toContain('voll');
		expect(backupReason("storage 'nas' is not online")).toContain('nicht erreichbar');
		expect(backupReason('blockdev: clocking')).toBe('Proxmox hat einen Fehler gemeldet.');
		expect(backupText(judge(success(9 * DAY), rules))).toContain('vor 9 Tagen');
	});
});

describe('Lesen der Protokolle', () => {
	let tasks: Task[];
	let logs: Record<string, string[] | ProxmoxError>;
	let read: string[];
	let since: number[];
	const db = openDatabase(':memory:');
	const source = {
		nodeTasks: (_: string, from: number) => {
			since.push(from);
			return Promise.resolve(tasks);
		},
		taskLog: (_: string, upid: string) => {
			read.push(upid);
			const found = logs[upid] ?? [];
			return Array.isArray(found) ? Promise.resolve(found) : Promise.reject(found);
		}
	};
	const guest = (vmid: number, node = 'a') => ({ vmid, node, lock: null });
	const ok = (vmid: number) => [`INFO: Starting Backup of VM ${vmid} (lxc)`, `INFO: Finished Backup of VM ${vmid} (00:00:01)`];
	beforeEach(() => {
		[tasks, logs, read, since] = [[], {}, [], []];
		db.exec('DELETE FROM backup_tasks');
	});

	it('liest jedes Protokoll nur einmal, auch nach einem Neustart', async () => {
		tasks = [task(), task({ upid: 'U2', state: 'running', endedAt: null, result: null }), task({ upid: 'U3', type: 'vzstart', vmid: 101 })];
		logs.U1 = ok(101);
		const first = createBackups({ source, db });
		expect(first.info(guest(101), true, 7, false).tone).toBe('unknown');
		await first.sync(['a']);
		expect(first.info(guest(101), true, 7, false)).toMatchObject({ tone: 'good', lastSuccess: now - 100 });
		expect(first.info(guest(102), true, 7, false)).toMatchObject({ tone: 'warn', label: 'Kein Backup' });
		await first.sync(['a']);
		expect(since).toHaveLength(1);
		await createBackups({ source, db }).sync(['a']);
		expect(read).toEqual(['U1']);
	});
	it('meldet einen ganz gescheiterten Auftrag, bis wieder einer beginnt', async () => {
		tasks = [task({ state: 'failed', result: "storage 'nas' is not online" })];
		const backups = createBackups({ source, db });
		await backups.sync(['a']);
		expect(backups.failedJobs(['a', 'b'])).toMatchObject([{ node: 'a', error: "storage 'nas' is not online" }]);
		tasks = [task({ upid: 'U2', endedAt: now })];
		logs.U2 = ok(101);
		const later = createBackups({ source, db });
		await later.sync(['a']);
		expect(later.failedJobs(['a'])).toEqual([]);
	});
	it('zählt Backups eines früheren Dienstes mit derselben VMID nicht', async () => {
		tasks = [task({ vmid: 101 }), task({ upid: 'U2', type: 'vzcreate', vmid: 101, endedAt: now - 50 })];
		logs.U1 = ok(101);
		const backups = createBackups({ source, db });
		await backups.sync(['a']);
		expect(backups.info(guest(101), true, 7, false)).toMatchObject({ tone: 'unknown', label: 'Neu angelegt', last: null });
	});
	it('erkennt am Protokoll, wann ein Dienst angelegt wurde', async () => {
		tasks = [
			task({ type: 'vzcreate', vmid: 101, endedAt: now - 2 * DAY }), task({ upid: 'U2', type: 'qmcreate', vmid: 102, endedAt: now - 60 }),
			task({ upid: 'U3', type: 'vzcreate', vmid: 103, endedAt: now - 60, state: 'failed', result: 'x' })
		];
		const backups = createBackups({ source, db });
		await backups.sync(['a']);
		expect([101, 102, 103].map((vmid) => backups.info(guest(vmid), true, 7, false).tone)).toEqual(['warn', 'unknown', 'warn']);
	});
	it('nennt die Backups der letzten Tage, aber keine von einem früheren Dienst', async () => {
		tasks = [task({ vmid: 101, endedAt: now - 300 }), task({ upid: 'U2', type: 'vzcreate', vmid: 101, endedAt: now - 200 }), task({ upid: 'U3', vmid: 101, endedAt: now - 100, state: 'failed', result: 'x' }), task({ upid: 'U4', vmid: 102, endedAt: now - 5 * DAY })];
		const backups = createBackups({ source, db });
		await backups.sync(['a']);
		expect(backups.recent(101, now - DAY)).toEqual([{ at: now - 100, ok: false, error: 'x' }]);
		expect(backups.recent(102, now - DAY)).toEqual([]);
	});
	it('nennt das Ergebnis pro Dienst für eine Aufgabe', async () => {
		tasks = [task(), task({ upid: 'U2', type: 'vzsnapshot', vmid: 101 })];
		logs.U1 = ok(101);
		const backups = createBackups({ source, db });
		await backups.sync(['a']);
		expect(backups.results([...tasks, task({ upid: 'neu' })])).toEqual({ U1: [{ vmid: 101, ok: true, error: null }], neu: [] });
	});
	describe('Dateien auf dem Speicher', () => {
		/** Three nights, each backup took 100 seconds */
		const ends = [now - 2 * DAY, now - DAY, now - 3600];
		const look = async (starts: number[] | null, change: { listedAt?: number; node?: string; days?: number } = {}) => {
			tasks = ends.map((endedAt, index) => task({ upid: `N${index}`, vmid: 101, startedAt: endedAt - 100, endedAt }));
			ends.forEach((_, index) => (logs[`N${index}`] = ok(101)));
			const list = starts && { at: change.listedAt ?? now, starts: new Map([[101, starts]]) };
			const backups = createBackups({ source, db, files: (node) => (node === (change.node ?? 'a') ? list : null) });
			await backups.sync(['a', 'b']);
			return backups.info(guest(101), true, change.days ?? 7, false);
		};
		const starts = ends.map((end) => end - 100);
		it('zählen nur, solange sie da sind', async () => {
			expect(await look(starts)).toMatchObject({ tone: 'good', lastSuccess: ends[2], missing: false });
			// Older ones may be pruned.
			expect(await look([starts[2]!])).toMatchObject({ tone: 'good', lastSuccess: ends[2], missing: false });
			const gone = await look([]);
			expect(gone).toMatchObject({ tone: 'warn', label: 'Datei fehlt', lastSuccess: null, missing: true });
			expect(backupText(gone)).toContain('nicht mehr da');
			expect(backupAttention([{ vmid: 101, title: 'D101' }], { 101: gone }, [])).toMatchObject([{ title: 'D101: Backup-Datei fehlt', text: expect.stringContaining('auf keinem Speicher') }]);
		});
		it('das neueste vorhandene bestimmt das Alter', async () => {
			expect(await look([starts[0]!])).toMatchObject({ tone: 'good', lastSuccess: ends[0], missing: true });
			expect(await look([starts[0]!], { days: 1 })).toMatchObject({ tone: 'warn', label: 'Zu alt', lastSuccess: ends[0] });
		});
		it('gelten nie als gelöscht, wenn es unklar ist', async () => {
			const good = { tone: 'good', lastSuccess: ends[2], missing: false };
			expect(await look(null)).toMatchObject(good);
			// Listed before the backup was done
			expect(await look([], { listedAt: ends[2]! - 50 })).toMatchObject(good);
			// Only another host has answered, and it may not see the same storage.
			expect(await look([], { node: 'b' })).toMatchObject(good);
		});
	});
	it('überspringt ein kaputtes Protokoll und merkt sich einen Ausfall', async () => {
		tasks = [task(), task({ upid: 'U2' })];
		logs = { U1: new ProxmoxError('other', '500'), U2: ok(102) };
		const backups = createBackups({ source, db });
		await backups.sync(['a']);
		expect(backups.info(guest(102), true, 7, false).tone).toBe('good');
		expect(backups.unreadable(['a'])).toEqual([]);

		const broken = createBackups({ source: { ...source, nodeTasks: () => Promise.reject(new ProxmoxError('node', '595')) }, db });
		await broken.sync(['a']);
		expect(broken.unreadable(['a'])).toEqual(['a']);
		expect(broken.info(guest(103), true, 7, false).label).toBe('Unbekannt');
	});
	it('passt zu den Demo-Fällen', async () => {
		const tones = async (scenario: DemoScenario) => {
			const demo = createDemoSource(() => scenario);
			const { guests } = await demo.overview();
			const backups = createBackups({ source: demo, db: openDatabase(':memory:') });
			await backups.sync(['pve-1', 'pve-2', 'pve-3']);
			return Object.fromEntries(guests.map((g) => [g.vmid, backups.info(g, true, 7, [204, 305].includes(g.vmid)).tone]));
		};
		expect(new Set(Object.values(await tones('healthy')))).toEqual(new Set(['good', 'off']));
		expect(await tones('problems')).toMatchObject({ 202: 'bad', 205: 'warn', 201: 'good' });
	});
	it('legt eine Backup-Nacht der Demo zu jeder Uhrzeit auf einen einzigen Tag', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		try {
			for (let hour = 0; hour < 24; hour++) {
				vi.setSystemTime(new Date(2026, 11, 26, hour, 45));
				const tasks = await createDemoSource(() => 'problems').nodeTasks('pve-1', Date.now() / 1000 - 5 * DAY);
				const jobs = tasks.filter(({ type, vmid }) => type === 'vzdump' && !vmid);
				expect(jobs.length).toBeGreaterThan(3);
				for (const { startedAt, endedAt } of jobs) {
					expect(new Date(startedAt * 1000).toDateString()).toBe(new Date(endedAt! * 1000).toDateString());
					expect(endedAt! * 1000).toBeLessThan(Date.now());
				}
			}
		} finally {
			vi.useRealTimers();
		}
	});
});

describe('Punkte der letzten Tage', () => {
	const at = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime() / 1000;
	const one = (day: number, hour: number, ok: boolean) => ({ at: at(day, hour), ok, error: ok ? null : 'No space left' });
	it('fasst die Dienste zusammen und trennt „kein Backup“ von „unbekannt“', () => {
		const row = (vmid: number, tries: ReturnType<typeof one>[], unsure = false) => ({ vmid, title: `D${vmid}`, tries, unsure });
		const rows = [row(1, [one(24, 3, true), one(23, 3, false)]), row(2, [one(24, 3, false), one(23, 3, false)]), row(3, [one(22, 3, true)], true), row(4, [])];
		const nights = backupNights(rows, [{ node: 'a', at: at(21, 3), error: 'x' }], new Date(2026, 11, 24, 12)).toReversed();
		expect(nights.slice(0, 5).map(({ outcome }) => outcome)).toEqual(['partly', 'failed', 'ok', 'failed', 'nothing']);
		expect(nights[0]).toMatchObject({ good: [{ vmid: 1 }], failed: [{ row: { vmid: 2 }, error: 'No space left' }], without: [{ vmid: 4 }], unsure: [{ vmid: 3 }], jobs: [] });
		expect(nights[3]!.jobs).toHaveLength(1);
	});
	it('zeigt 14 Tage, und der letzte Versuch eines Tages zählt', () => {
		const days = backupDays(
			[one(24, 9, true), one(24, 3, false), one(23, 23, false), one(11, 0, true), one(10, 23, true)],
			new Date(2026, 11, 24, 23, 30)
		);
		expect(days.map(({ last }) => last?.ok ?? null)).toEqual([true, ...Array<null>(11).fill(null), false, true]);
	});
	it('lässt bei der Zeitumstellung keinen Tag aus', () => {
		const days = backupDays([], new Date(2026, 10, 1, 0, 30));
		expect(new Set(days.map((day) => new Date(day.at * 1000).toDateString())).size).toBe(14);
	});
});

describe('Prognose für den Speicher', () => {
	const points = (perDay: number, days = 30) =>
		Array.from({ length: days * 4 }, (_, i) => ({ time: now - days * DAY + i * 21_600, used: 500 + (i / 4) * perDay }));

	it('rechnet das Wachstum der letzten Wochen weiter', () => {
		expect(forecast(points(10), 800, 1000)).toEqual({ kind: 'full', days: 20 });
		expect(forecast(points(-1), 470, 1000)).toEqual({ kind: 'steady' });
		expect(forecast(points(0.1), 503, 1000)).toEqual({ kind: 'steady' });
	});
	it('lässt sich von einem einzelnen Sprung nicht täuschen', () => {
		const jump = points(0).map((point) => ({ ...point, used: point.time > now - 4 * DAY ? 800 : 500 }));
		expect(forecast(jump, 800, 1000)).toEqual({ kind: 'steady' });
	});
	it('rät nicht, wenn Daten fehlen', () => {
		expect(forecast([], 1, 1000)).toEqual({ kind: 'unknown' });
		expect(forecast(points(10, 3), 530, 1000)).toEqual({ kind: 'unknown' });
		expect(forecast(points(10), null, 1000)).toEqual({ kind: 'unknown' });
	});
	it('nennt Zeiträume, die man versteht', () => {
		const text = (days: number) => forecastText({ kind: 'full', days });
		expect(text(1)).toContain('morgen');
		expect(text(10)).toContain('10 Tagen');
		expect(text(42)).toContain('6 Wochen');
		expect(text(200)).toContain('7 Monaten');
	});
});

describe('Einstellung', () => {
	it('nimmt nur 1 bis 90 Tage', () => {
		const parse = (raw: string) => {
			const form = new FormData();
			form.set('backupDays', raw);
			return parseDays(form, 'backupDays').ok;
		};
		expect(['1', '7', '90'].map(parse)).toEqual([true, true, true]);
		expect(['0', '91', '7.5', '', '-1'].map(parse)).toEqual([false, false, false, false, false]);
	});
});
