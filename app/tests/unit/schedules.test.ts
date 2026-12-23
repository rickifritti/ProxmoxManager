import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openDatabase } from '../../src/lib/server/db/index.ts';
import { parseSchedule } from '../../src/lib/server/services/input.ts';
import {
	createSchedules,
	GRACE,
	scheduleAttention,
	scheduledChoice,
	WINDOW,
	type LaunchResult,
	type Schedules
} from '../../src/lib/server/services/schedules.ts';
import { formatRun, nextRun, scheduleTitle } from '../../src/lib/schedules.ts';
import type { ScheduleSpec } from '../../src/lib/types.ts';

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
