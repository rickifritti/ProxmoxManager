import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { withLanguage } from '../../src/lib/server/language.ts';
import { openDatabase } from '../../src/lib/server/db/index.ts';
import { parseSchedule } from '../../src/lib/server/services/input.ts';
import {
	createSchedules,
	GRACE,
	scheduleAttention,
	scheduledChoice,
	toRunItems,
	WINDOW,
	type LaunchResult,
	type Schedules
} from '../../src/lib/server/services/schedules.ts';
import { axisOf, NOW_AT, outcomeOf, placeOf, runsText, spread, upcoming } from '../../src/lib/schedule-axis.ts';
import { addDemoRuns } from '../../src/lib/server/services/schedules-demo.ts';
import { formatRun, nextRun, scheduleTitle } from '../../src/lib/schedules.ts';
import type { BulkItem, BulkItemState, Schedule, ScheduleRun, ScheduleSpec } from '../../src/lib/types.ts';

const spec: ScheduleSpec = {
	kind: 'app', repeat: 'daily', weekday: 7, monthday: 1, time: '04:00', zone: 'Europe/Berlin', vmids: null, backup: 'service', onError: 'continue', autoRollback: false
};
const unix = (iso: string) => Date.parse(iso) / 1000;
const next = (change: Partial<ScheduleSpec>, after: string) =>
	new Date(nextRun({ ...spec, ...change }, unix(after)) * 1000).toISOString().slice(0, 16);

describe('Nächster Termin', () => {
	it('rechnet mit der Uhr des Nutzers, nicht mit der des Containers', () => {
		expect(next({}, '2026-12-22T02:59:59Z')).toBe('2026-12-22T03:00');
		expect(next({ zone: 'UTC' }, '2026-12-22T02:59:59Z')).toBe('2026-12-22T04:00');
		// 23:30 UTC is already the next day in Berlin.
		expect(next({ time: '00:15' }, '2026-12-22T23:30:00Z')).toBe('2026-12-23T23:15');
	});
	it('liegt immer nach dem jetzigen Zeitpunkt', () => {
		expect(next({}, '2026-12-22T03:00:00Z')).toBe('2026-12-23T03:00');
	});
	it('findet Wochentag und Tag im Monat', () => {
		expect(next({ repeat: 'weekly' }, '2026-12-22T12:00:00Z')).toBe('2026-12-27T03:00');
		expect(next({ repeat: 'weekly' }, '2026-12-27T03:00:00Z')).toBe('2027-01-03T03:00');
		expect(next({ repeat: 'weekly', weekday: 1 }, '2026-12-22T12:00:00Z')).toBe('2026-12-28T03:00');
		expect(next({ repeat: 'monthly' }, '2026-12-22T12:00:00Z')).toBe('2027-01-01T03:00');
		expect(next({ repeat: 'monthly', monthday: 28 }, '2027-01-28T03:00:00Z')).toBe('2027-02-28T03:00');
	});
	it('behält die Uhrzeit über die Zeitumstellung', () => {
		expect(next({}, '2027-03-27T12:00:00Z')).toBe('2027-03-28T02:00');
		expect(next({}, '2027-10-30T12:00:00Z')).toBe('2027-10-31T03:00');
	});
	it('läuft an den Tagen der Zeitumstellung genau einmal', () => {
		for (const [from, to] of [['2027-03-26T12:00:00Z', '2027-03-30T12:00:00Z'], ['2027-10-29T12:00:00Z', '2027-11-02T12:00:00Z']] as const) {
			const days: string[] = [];
			for (let at = nextRun({ ...spec, time: '02:30' }, unix(from)); at < unix(to); at = nextRun({ ...spec, time: '02:30' }, at)) {
				days.push(new Date(at * 1000).toISOString().slice(0, 10));
			}
			expect(days).toHaveLength(4);
			expect(new Set(days).size).toBe(4);
		}
	});
	it('nennt sich in Klartext', () => {
		expect(scheduleTitle(spec)).toBe('Jeden Tag, 04:00');
		expect(scheduleTitle({ ...spec, repeat: 'weekly' })).toBe('Jeden Sonntag, 04:00');
		expect(scheduleTitle({ ...spec, repeat: 'monthly', monthday: 15 })).toBe('Am 15. jedes Monats, 04:00');
		expect(formatRun(unix('2026-12-27T03:00:00Z'), 'Europe/Berlin')).toMatch(/^So.*27\.12\..*04:00$/);
	});
});

describe('Ablauf', () => {
	let db: DatabaseSync;
	let clock: number;
	let answer: LaunchResult | Error;
	let schedules: Schedules;
	const launch = vi.fn(() => (answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer)));
	const create = () => createSchedules({ db, launch, now: () => clock });
	const only = () => schedules.list()[0]!;
	const due = unix('2026-12-23T03:00:00Z');

	beforeEach(() => {
		db = openDatabase(':memory:');
		clock = unix('2026-12-22T12:00:00Z');
		answer = { kind: 'started', text: 'Läuft gerade.' };
		launch.mockClear();
		schedules = create();
		schedules.save(null, spec);
	});

	it('startet zur Zeit genau einmal, auch nach einem Neustart der App', async () => {
		clock = due - 1;
		await schedules.tick();
		expect(launch).not.toHaveBeenCalled();
		clock = due + 1;
		await schedules.tick();
		schedules = create();
		await schedules.tick();
		expect(launch).toHaveBeenCalledTimes(1);
		expect(only()).toMatchObject({ nextAt: due + 86400, last: { kind: 'started' } });
		schedules.record(only().id, 'done', '1 aktualisiert');
		expect(only().last).toMatchObject({ kind: 'done', text: '1 aktualisiert' });
		expect(schedules.unseen()).toEqual([]);
	});
	it('wartet, versucht es jede Minute und startet dann', async () => {
		answer = { kind: 'wait', reason: 'Es lief gerade ein Backup.' };
		clock = due;
		await schedules.tick();
		clock += 30;
		await schedules.tick();
		expect(launch).toHaveBeenCalledTimes(1);
		expect(only().waiting).toBe('Es lief gerade ein Backup.');
		for (; clock < due + WINDOW - 60; clock += 60) await schedules.tick();
		answer = { kind: 'started', text: '' };
		clock = due + WINDOW;
		await schedules.tick();
		expect(only()).toMatchObject({ waiting: null, last: { kind: 'started' }, nextAt: due + 86400 });
	});
	it('lässt den Termin nach 2 Stunden ausfallen und meldet es, bis der Nutzer es gesehen hat', async () => {
		answer = { kind: 'wait', reason: 'Es lief gerade ein Backup.' };
		for (clock = due; clock <= due + WINDOW + 60; clock += 60) await schedules.tick();
		expect(only()).toMatchObject({ nextAt: due + 86400, last: { at: due, kind: 'missed', text: 'Es lief gerade ein Backup.' } });
		expect(scheduleAttention(schedules.unseen())).toMatchObject([
			{ tone: 'warn', text: 'Jeden Tag, 04:00 (Apps): Es lief gerade ein Backup.', target: { kind: 'schedules' } }
		]);
		schedules.markSeen();
		expect(schedules.unseen()).toEqual([]);
		expect(only().last?.kind).toBe('missed');
	});
	it('holt nichts nach, wenn die App aus war', async () => {
		clock = due + GRACE + 1;
		await schedules.tick();
		expect(launch).not.toHaveBeenCalled();
		expect(only().last).toMatchObject({ kind: 'missed', text: expect.stringContaining('nicht durchgehend an') });
		expect(only().nextAt).toBe(due + 86400);
	});
	it('versucht es nach einem unerwarteten Fehler nicht ständig neu', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		answer = new Error('kaputt');
		clock = due;
		await schedules.tick();
		await schedules.tick();
		expect(launch).toHaveBeenCalledTimes(1);
		expect(only().waiting).toContain('unerwarteten Fehler');
		log.mockRestore();
	});
	it('läuft pausiert nicht und holt beim Fortsetzen nichts nach', async () => {
		schedules.toggle(only().id, false);
		clock = due + 5;
		await schedules.tick();
		expect(only()).toMatchObject({ enabled: false, nextAt: null });
		// Changing a paused schedule must not switch it on.
		schedules.save(only().id, { ...spec, time: '05:00' });
		expect(only().nextAt).toBeNull();
		schedules.toggle(only().id, true);
		await schedules.tick();
		expect(launch).not.toHaveBeenCalled();
		expect(only().nextAt).toBe(due + 3600);
	});
	it('überschreibt keine Änderung, die während des Starts kam', async () => {
		launch.mockImplementationOnce(() => {
			schedules.toggle(only().id, false);
			return Promise.resolve({ kind: 'nothing', text: '' });
		});
		clock = due;
		await schedules.tick();
		expect(only()).toMatchObject({ enabled: false, nextAt: null, last: null });
	});
	it('ändert und löscht, aber nur, was es gibt', () => {
		schedules.save(only().id, { ...spec, vmids: [203] });
		expect(schedules.list()).toHaveLength(1);
		expect(only().vmids).toEqual([203]);
		schedules.remove(only().id);
		expect(schedules.list()).toEqual([]);
		expect(() => schedules.save('weg', spec)).toThrow('gibt es nicht mehr');
	});
});

it('sichert wie gewählt, bei Bind-Mounts mit Backup statt Snapshot', () => {
	const mounts = ['/mnt/fotos'];
	expect(scheduledChoice('service', 'none', [])).toBe('none');
	expect(scheduledChoice('service', 'snapshot', [])).toBe('snapshot');
	expect(scheduledChoice('service', 'backup', [])).toBe('backup');
	expect(scheduledChoice('service', 'none', mounts)).toBe('none');
	expect(scheduledChoice('service', 'snapshot', mounts)).toBe('backup');
	// The choice of the schedule wins.
	expect(scheduledChoice('snapshot', 'backup', [])).toBe('snapshot');
	expect(scheduledChoice('snapshot', 'none', mounts)).toBe('backup');
	expect(scheduledChoice('backup', 'none', [])).toBe('backup');
	expect(scheduledChoice('none', 'backup', mounts)).toBe('none');
});

it('hält Zeitpläne aus der Zeit vor den OS-Updates für App-Zeitpläne', () => {
	const db = openDatabase(':memory:');
	const old: Partial<ScheduleSpec> = { ...spec };
	delete old.kind;
	delete old.backup;
	delete old.autoRollback;
	db.prepare('INSERT INTO schedules (id, spec, next_at) VALUES (?, ?, ?)').run('alt', JSON.stringify(old), 1);
	const schedules = createSchedules({ db, launch: () => Promise.resolve({ kind: 'nothing', text: '' }) });
	expect(schedules.list()[0]).toMatchObject({ kind: 'app', backup: 'service', autoRollback: false });
	schedules.save('alt', { ...spec, kind: 'os' });
	expect(schedules.list()[0]!.kind).toBe('os');
});

describe('Verlauf', () => {
	const DAY = 86_400;
	const now = unix('2026-12-22T12:00:00Z');
	const item = (vmid: number, state: BulkItemState): BulkItem => ({
		vmid, title: `Dienst ${vmid}`, state, change: state === 'done' ? { from: '1.0', to: '1.1' } : null,
		problem: state === 'done' ? null : { title: 'Hat nicht geklappt', hint: 'Mehr dazu' }
	}) as BulkItem;
	const run = (at: number, outcome: ScheduleRun['outcome'] = 'ok', id = at): ScheduleRun => ({ id, at, outcome, text: '', items: [] });
	const setup = () => {
		const db = openDatabase(':memory:');
		const clock = { now };
		const schedules = createSchedules({ db, launch: () => Promise.resolve({ kind: 'nothing', text: 'Nichts zu aktualisieren.' }), now: () => clock.now });
		schedules.save(null, spec);
		return { db, clock, schedules, id: schedules.list()[0]!.id };
	};

	it('nennt einen Lauf nur dann gut, wenn alles geklappt hat', () => {
		const outcome = (...states: BulkItemState[]) => outcomeOf(states.map((state) => ({ state })));
		expect(outcome('done', 'done')).toBe('ok');
		for (const state of ['rolled_back', 'skipped', 'needs_input'] as const) expect(outcome('done', state)).toBe('partly');
		for (const state of ['failed', 'interrupted'] as const) expect(outcome('done', 'rolled_back', state)).toBe('failed');
	});
	it('merkt sich jeden Lauf mit seinen Containern, aber nicht den Start', () => {
		const { schedules, id } = setup();
		schedules.record(id, 'started', 'Läuft gerade.');
		expect(schedules.runs(id, 0)).toEqual([]);
		schedules.record(id, 'done', '1 aktualisiert, 1 fehlgeschlagen', now - 60, toRunItems([item(203, 'done'), item(105, 'failed')]));
		schedules.record(id, 'nothing', 'Nichts zu aktualisieren.');
		expect(schedules.runs(id, 0)).toMatchObject([
			{
				at: now - 60, outcome: 'failed', text: '1 aktualisiert, 1 fehlgeschlagen',
				items: [{ vmid: 203, state: 'done', change: { from: '1.0', to: '1.1' }, problem: null }, { vmid: 105, state: 'failed', problem: 'Hat nicht geklappt' }]
			},
			{ at: now, outcome: 'nothing', items: [] }
		]);
		expect(schedules.runs(id, now)).toHaveLength(1);
		expect(schedules.list()[0]!.last).toMatchObject({ kind: 'nothing' });
	});
	it('zeigt Läufe von vor v1.1.0 auch auf Englisch, fertige Sätze bleiben', () => {
		const { db, schedules, id } = setup();
		const old = (at: number, outcome: string, text: string, items: unknown[]) =>
			db.prepare('INSERT INTO schedule_runs (schedule_id, at, outcome, text, items) VALUES (?, ?, ?, ?, ?)').run(id, at, outcome, text, JSON.stringify(items));
		old(now - 2, 'failed', '1 fehlgeschlagen', [{ vmid: 105, title: 'Grafana', state: 'failed', change: null, problem: 'Hat nicht geklappt' }]);
		old(now - 1, 'missed', 'Es lief gerade ein Backup.', []);
		db.prepare('UPDATE schedules SET last = ?').run(JSON.stringify({ at: now - 1, kind: 'missed', text: 'Es lief gerade ein Backup.' }));
		withLanguage('en', () => {
			expect(schedules.runs(id, 0)).toMatchObject([{ text: '1 failed', items: [{ problem: 'Hat nicht geklappt' }] }, { text: 'Es lief gerade ein Backup.' }]);
			expect(schedules.list()[0]!.last?.text).toBe('Es lief gerade ein Backup.');
		});
	});
	it('hält ausgefallene Termine zur geplanten Zeit fest', async () => {
		const { schedules, clock, id } = setup();
		const due = schedules.list()[0]!.nextAt!;
		clock.now = due + GRACE + 1;
		await schedules.tick();
		expect(schedules.runs(id, 0)).toMatchObject([{ at: due, outcome: 'missed' }]);
	});
	it('löscht alte Läufe und die eines gelöschten Zeitplans', () => {
		const { db, schedules, clock, id } = setup();
		const count = () => (db.prepare('SELECT count(*) AS n FROM schedule_runs').get() as { n: number }).n;
		schedules.record(id, 'nothing', 'alt');
		clock.now += 390 * DAY;
		schedules.record(id, 'nothing', 'neuer');
		expect(count()).toBe(2);
		clock.now += 20 * DAY;
		schedules.record(id, 'nothing', 'neu');
		expect(schedules.runs(id, 0).map(({ text }) => text)).toEqual(['neuer', 'neu']);
		schedules.remove(id);
		expect(count()).toBe(0);
		// Its updates may still have been running.
		schedules.record(id, 'done', '1 aktualisiert');
		expect(count()).toBe(0);
	});
	it('übernimmt beim Update der App den letzten Lauf', () => {
		const dir = mkdtempSync(join(tmpdir(), 'pm-verlauf-'));
		try {
			const path = join(dir, 'app.db');
			const before = openDatabase(path);
			const { user_version: version } = before.prepare('PRAGMA user_version').get() as { user_version: number };
			before.exec(`DROP TABLE schedule_runs; PRAGMA user_version = ${version - 1};`);
			const add = before.prepare('INSERT INTO schedules (id, spec, next_at, last) VALUES (?, ?, 1, ?)');
			const last = (kind: string, text: string) => JSON.stringify({ at: 5, kind, text });
			add.run('gut', JSON.stringify(spec), last('done', '2 aktualisiert'));
			add.run('zurück', JSON.stringify(spec), last('done', '1 aktualisiert, 1 zurückgerollt'));
			add.run('kaputt', JSON.stringify(spec), last('done', '1 zurückgerollt, 1 fehlgeschlagen'));
			add.run('aus', JSON.stringify(spec), last('missed', 'Es lief gerade ein Backup.'));
			add.run('läuft', JSON.stringify(spec), last('started', 'Läuft gerade.'));
			add.run('neu', JSON.stringify(spec), null);
			before.close();
			const db = openDatabase(path);
			const schedules = createSchedules({ db, launch: () => Promise.reject(new Error('Nicht nötig')) });
			const outcomes = Object.fromEntries(schedules.list().map(({ id }) => [id, schedules.runs(id, 0).map(({ at, outcome }) => [at, outcome])]));
			expect(outcomes).toEqual({ gut: [[5, 'ok']], zurück: [[5, 'partly']], kaputt: [[5, 'failed']], aus: [[5, 'missed']], läuft: [], neu: [] });
			db.close();
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('setzt Läufe nach ihrer Zeit auf die Achse', () => {
		for (const repeat of ['daily', 'weekly', 'monthly'] as const) {
			expect(placeOf(now, now, repeat)).toBe(NOW_AT);
			expect(placeOf(now - axisOf[repeat].past, now, repeat)).toBeCloseTo(0);
		}
		const marks = spread([run(now - 10 * DAY), run(now - 5 * DAY)], now, 'daily', 0.02);
		expect(marks.map(({ place }) => place)).toEqual([placeOf(now - 10 * DAY, now, 'daily'), placeOf(now - 5 * DAY, now, 'daily')]);
	});
	it('schiebt dichte Läufe auseinander, damit jeder antippbar bleibt', () => {
		const gap = 0.05;
		const marks = spread([run(now - 40), run(now - 30), run(now - 20), run(now - 10)], now, 'weekly', gap);
		expect(marks.map((mark) => mark.run.at)).toEqual([now - 40, now - 30, now - 20, now - 10]);
		expect(marks.at(-1)!.place).toBeLessThan(NOW_AT);
		for (let index = 1; index < marks.length; index++) expect(marks[index]!.place - marks[index - 1]!.place).toBeGreaterThanOrEqual(gap - 1e-9);
		// With too many of them, the newest ones stay.
		const many = spread(Array.from({ length: 50 }, (_, index) => run(now - 50 + index)), now, 'weekly', gap);
		expect(many.length).toBeLessThan(20);
		expect(many.at(-1)!.run.at).toBe(now - 1);
		expect(many[0]!.place).toBeGreaterThanOrEqual(0);
	});
	it('zeigt die nächsten Termine, solange der Zeitplan nicht pausiert', () => {
		const schedule = { ...spec, repeat: 'weekly', nextAt: nextRun({ ...spec, repeat: 'weekly' }, now) } as Schedule;
		const next = upcoming(schedule, now, 0.03);
		expect(next.map(({ at }) => new Date(at * 1000).toISOString().slice(0, 10))).toEqual(['2026-12-27', '2027-01-03']);
		for (const { place } of next) expect(place > NOW_AT && place < 1).toBe(true);
		expect(upcoming({ ...schedule, nextAt: null }, now, 0.03)).toEqual([]);
		// It is due, but still waiting.
		expect(upcoming({ ...schedule, nextAt: now - 60 }, now, 0.03)[0]!.place).toBeGreaterThan(NOW_AT);
	});
	it('fasst die Läufe zusammen', () => {
		expect(runsText([])).toBe('');
		expect(runsText([run(1)])).toBe('1 Lauf, keine Probleme');
		expect(runsText([run(1), run(2, 'nothing'), run(3, 'failed'), run(4, 'partly'), run(5, 'missed')])).toBe('4 Läufe, 2 mit Problemen, 1 nicht gestartet');
		expect(runsText([run(1, 'missed')])).toBe('1 nicht gestartet');
	});
	it('zeigt in der Demo jede Art von Lauf', () => {
		const { schedules, id } = setup();
		addDemoRuns(schedules);
		expect(new Set(schedules.runs(id, 0).map(({ outcome }) => outcome))).toEqual(new Set(['ok', 'partly', 'failed', 'nothing', 'missed']));
	});
});

describe('Eingaben', () => {
	const good = { kind: 'app', repeat: 'weekly', weekday: '7', time: '04:00', zone: 'Europe/Berlin', scope: 'all', backup: 'service', onError: 'stop' };
	const parse = (change: Record<string, string>, vmids: string[] = []) => {
		const form = new FormData();
		for (const [key, value] of Object.entries({ ...good, ...change })) form.set(key, value);
		for (const vmid of vmids) form.append('vmid', vmid);
		return parseSchedule(form);
	};
	it('nimmt gültige Zeitpläne an', () => {
		expect(parse({})).toEqual({ ok: true, value: { ...spec, repeat: 'weekly', onError: 'stop' } });
		const undo = { autoRollback: 'on' };
		expect(parse({ ...undo, backup: 'snapshot' })).toMatchObject({ value: { autoRollback: true } });
		expect(parse({ ...undo, backup: 'service' })).toMatchObject({ value: { autoRollback: true } });
		for (const backup of ['backup', 'none']) expect(parse({ ...undo, backup })).toMatchObject({ value: { autoRollback: false } });
		expect(parse({ ...undo, backup: 'snapshot', kind: 'os' })).toMatchObject({ value: { autoRollback: false } });
		expect(parse({ scope: 'some' }, ['203', '203', '105'])).toMatchObject({ value: { vmids: [203, 105] } });
		// Boxes that are no longer visible do not count.
		expect(parse({}, ['203'])).toMatchObject({ value: { vmids: null } });
	});
	it.each([
		{ kind: '' }, { repeat: 'hourly' }, { weekday: '0' }, { weekday: '8' }, { repeat: 'monthly', monthday: '29' }, { repeat: 'monthly' },
		{ time: '24:00' }, { time: '4' }, { time: '' }, { zone: 'Mond/Krater' }, { zone: 'x'.repeat(99) }, { onError: '' }, { backup: '' }, { backup: 'rm -rf' }, { scope: '' }, { scope: 'some' }
	] as Record<string, string>[])('lehnt %o ab', (change) => {
		expect(parse(change).ok).toBe(false);
	});
	it('lehnt ungültige Nummern ab', () => {
		expect(parse({ scope: 'some' }, ['203', '1; ls']).ok).toBe(false);
	});
});
