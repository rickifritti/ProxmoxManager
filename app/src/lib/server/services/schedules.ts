import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { nextRun, scheduleTitle } from '../../schedules.ts';
import type { AttentionItem, BackupChoice, BulkItem, RunOutcome, Schedule, ScheduleBackup, ScheduleResult, ScheduleRun, ScheduleRunItem, ScheduleSpec } from '../../types.ts';
import { kindText } from '../../updates.ts';
import { Refused } from './power.ts';

/** A run that cannot start in this time is dropped. Nobody wants updates in the middle of the day. */
export const WINDOW = 2 * 3600;
/** Later than this without a reason to wait means that the app was off. Such a run is not made up for. */
export const GRACE = 10 * 60;
const RETRY = 60;
const MOST = 20;
/** Older runs are deleted. A monthly schedule shows the last year. */
const KEEP = 400 * 86_400;

/** "nothing" and "started" settle the run. "wait" means that it is tried again soon. */
export type LaunchResult = { kind: 'started' | 'nothing'; text: string } | { kind: 'wait'; reason: string };

export interface SchedulesDeps {
	db: DatabaseSync;
	launch: (schedule: Schedule) => Promise<LaunchResult>;
	/** Unix time in seconds */
	now?: () => number;
}

interface Row {
	id: string;
	enabled: number;
	spec: string;
	next_at: number | null;
	last: string | null;
	seen: number;
}

/**
 * An update only runs without a way back if the schedule or the container says so.
 * Snapshots do not work with bind mounts, a backup takes their place.
 */
export function scheduledChoice(wanted: ScheduleBackup, saved: BackupChoice, bindMounts: string[]): BackupChoice {
	const choice = wanted === 'service' ? saved : wanted;
	if (choice === 'none') return 'none';
	return choice === 'backup' || bindMounts.length > 0 ? 'backup' : 'snapshot';
}

/** One broken update is enough for a failed run, even if the others went well. */
export function outcomeOf(items: Pick<BulkItem, 'state'>[]): RunOutcome {
	if (items.some(({ state }) => state === 'failed' || state === 'interrupted')) return 'failed';
	return items.every(({ state }) => state === 'done') ? 'ok' : 'partly';
}
export const toRunItems = (items: BulkItem[]): ScheduleRunItem[] =>
	items.map(({ vmid, title, state, change, packages, restarted, problem }) => ({
		vmid, title, state, change, ...(packages === undefined ? {} : { packages, restarted: restarted ?? false }), problem: problem?.title ?? null
	}));

/** Keeps the schedules and starts them when they are due. */
export function createSchedules({ db, launch, now = () => Math.floor(Date.now() / 1000) }: SchedulesDeps) {
	const waiting = new Map<string, { reason: string; retryAt: number }>();

	const rows = (where = '') => db.prepare(`SELECT * FROM schedules ${where}`).all() as unknown as Row[];
	const toSchedule = (row: Row): Schedule => ({
		// Schedules from before there were updates of the system have no kind.
		kind: 'app',
		// Older ones always took the setting of the container.
		backup: 'service',
		autoRollback: false,
		...(JSON.parse(row.spec) as Omit<ScheduleSpec, 'kind' | 'backup' | 'autoRollback'>),
		id: row.id,
		enabled: row.enabled === 1,
		nextAt: row.next_at,
		last: row.last ? (JSON.parse(row.last) as ScheduleResult) : null,
		waiting: row.next_at !== null && row.next_at <= now() ? (waiting.get(row.id)?.reason ?? null) : null
	});

	function record(id: string, kind: ScheduleResult['kind'], text: string, at = now(), items: ScheduleRunItem[] = []) {
		db.prepare('UPDATE schedules SET last = ?, seen = ? WHERE id = ?').run(
			JSON.stringify({ at, kind, text } satisfies ScheduleResult),
			kind === 'missed' ? 0 : 1,
			id
		);
		if (kind === 'started') return;
		keep(id, { at, outcome: kind === 'done' ? outcomeOf(items) : kind, text, items });
		db.prepare('DELETE FROM schedule_runs WHERE at < ?').run(now() - KEEP);
	}
	/** The schedule may have been deleted while its updates were still running. */
	function keep(id: string, { at, outcome, text, items }: Omit<ScheduleRun, 'id'>) {
		db.prepare('INSERT INTO schedule_runs (schedule_id, at, outcome, text, items) SELECT id, ?, ?, ?, ? FROM schedules WHERE id = ?').run(at, outcome, text, JSON.stringify(items), id);
	}
	/** Only if the user has not changed the schedule in the meantime. */
	function settle(schedule: Schedule, kind: ScheduleResult['kind'], text: string) {
		waiting.delete(schedule.id);
		const { changes } = db
			.prepare('UPDATE schedules SET next_at = ? WHERE id = ? AND next_at = ?')
			.run(nextRun(schedule, now()), schedule.id, schedule.nextAt);
		if (changes === 1 || kind === 'started') record(schedule.id, kind, text, kind === 'missed' ? schedule.nextAt! : now());
	}

	return {
		record,
		/** Only for the demo, which makes up a past */
		keep,
		/** Runs since then, oldest first */
		runs(id: string, since: number): ScheduleRun[] {
			const found = db.prepare('SELECT id, at, outcome, text, items FROM schedule_runs WHERE schedule_id = ? AND at >= ? ORDER BY at, id').all(id, since) as unknown as (Omit<ScheduleRun, 'items'> & { items: string })[];
			return found.map((run) => ({ ...run, items: JSON.parse(run.items) as ScheduleRunItem[] }));
		},
		list: (): Schedule[] => rows().map(toSchedule).sort((a, b) => (a.nextAt ?? Infinity) - (b.nextAt ?? Infinity) || a.id.localeCompare(b.id)),
		/** Creates one if there is no id. Throws Refused. */
		save(id: string | null, spec: ScheduleSpec): void {
			const next = nextRun(spec, now());
			if (id) {
				waiting.delete(id);
				const { changes } = db
					.prepare('UPDATE schedules SET spec = ?, next_at = CASE enabled WHEN 1 THEN ? END WHERE id = ?')
					.run(JSON.stringify(spec), next, id);
				if (changes === 0) throw new Refused('Diesen Zeitplan gibt es nicht mehr.');
				return;
			}
			if (rows().length >= MOST) throw new Refused(`Mehr als ${MOST} Zeitpläne gehen nicht.`);
			db.prepare('INSERT INTO schedules (id, spec, next_at) VALUES (?, ?, ?)').run(randomUUID(), JSON.stringify(spec), next);
		},
		toggle(id: string, enabled: boolean): void {
			const row = rows().find((entry) => entry.id === id);
			if (!row) return;
			waiting.delete(id);
			db.prepare('UPDATE schedules SET enabled = ?, next_at = ? WHERE id = ?').run(
				enabled ? 1 : 0,
				enabled ? nextRun(toSchedule(row), now()) : null,
				id
			);
		},
		remove(id: string): void {
			waiting.delete(id);
			db.prepare('DELETE FROM schedules WHERE id = ?').run(id);
		},
		/** Missed runs that the user has not seen yet */
		unseen: (): Schedule[] => rows('WHERE seen = 0').map(toSchedule),
		markSeen: () => void db.exec('UPDATE schedules SET seen = 1'),
		/** Starts what is due. Does nothing most of the time. */
		async tick(): Promise<void> {
			for (const row of rows('WHERE enabled = 1 AND next_at IS NOT NULL ORDER BY next_at')) {
				if (row.next_at! > now()) return;
				const schedule = toSchedule(row);
				const before = waiting.get(row.id);
				if (now() - row.next_at! > (before ? WINDOW : GRACE)) {
					settle(schedule, 'missed', before?.reason ?? 'Die App war zu dieser Zeit nicht durchgehend an.');
					continue;
				}
				if (before && before.retryAt > now()) continue;
				const result = await launch(schedule).catch((error: unknown): LaunchResult => {
					console.error(error);
					return { kind: 'wait', reason: 'Beim Start gab es einen unerwarteten Fehler.' };
				});
				if (result.kind === 'wait') waiting.set(row.id, { reason: result.reason, retryAt: now() + RETRY });
				else settle(schedule, result.kind, result.text);
			}
		},
		forgetResults() {
			waiting.clear();
			db.exec('UPDATE schedules SET last = NULL, seen = 1; DELETE FROM schedule_runs;');
		}
	};
}

export type Schedules = ReturnType<typeof createSchedules>;

export const scheduleAttention = (missed: Schedule[]): AttentionItem[] =>
	missed.map((schedule) => ({
		id: `schedule-${schedule.id}`,
		tone: 'warn',
		title: 'Geplante Updates sind ausgefallen',
		text: `${scheduleTitle(schedule)} (${kindText[schedule.kind]}): ${schedule.last?.text ?? ''}`,
		target: { kind: 'schedules' }
	}));
