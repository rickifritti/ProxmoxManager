import { nextRun } from './schedules.ts';
import type { BulkItem, Repeat, RunOutcome, Schedule, ScheduleRun } from './types.ts';

const DAY = 86_400;
/** Where the present is, as a share of the width */
export const NOW_AT = 0.84;

/** How far back the axis goes, in seconds. About a dozen runs fit on it, no matter how often the schedule repeats. */
export const axisOf: Record<Repeat, { past: number; from: string; to: string }> = {
	daily: { past: 14 * DAY, from: 'vor 2 Wochen', to: 'in 3 Tagen' },
	weekly: { past: 12 * 7 * DAY, from: 'vor 12 Wochen', to: 'in 2 Wochen' },
	monthly: { past: 366 * DAY, from: 'vor 1 Jahr', to: 'in 2 Monaten' }
};

/** The place of a time, from 0 to 1. Time runs evenly here. */
export const placeOf = (at: number, now: number, repeat: Repeat): number => NOW_AT + ((at - now) / axisOf[repeat].past) * NOW_AT;

/**
 * The place of each run, oldest first. Runs that were started by hand can lie
 * very close together. They move apart to the left, so that each can be tapped.
 * `gap` is the least distance, as a share of the width.
 */
export function spread(runs: ScheduleRun[], now: number, repeat: Repeat, gap: number): { run: ScheduleRun; place: number }[] {
	const placed: { run: ScheduleRun; place: number }[] = [];
	let limit = NOW_AT - gap;
	for (const run of runs.toReversed()) {
		const place = Math.min(placeOf(run.at, now, repeat), limit);
		// There is no room left. The older ones are out of sight.
		if (place < 0) break;
		placed.push({ run, place });
		limit = place - gap;
	}
	return placed.reverse();
}

/** The next times that fit on the axis, clear of the present and of the right end. None while the schedule is paused. */
export function upcoming(schedule: Schedule, now: number, gap: number): { at: number; place: number }[] {
	const times: { at: number; place: number }[] = [];
	if (schedule.nextAt === null) return times;
	for (let at = Math.max(schedule.nextAt, now); ; at = nextRun(schedule, at)) {
		const place = Math.max(placeOf(at, now, schedule.repeat), NOW_AT + gap / 2);
		if (place > 1 - gap / 2) return times;
		times.push({ at, place });
	}
}

/** One broken update is enough for a failed run, even if the others went well. */
export function outcomeOf(items: Pick<BulkItem, 'state'>[]): RunOutcome {
	if (items.some(({ state }) => state === 'failed' || state === 'interrupted')) return 'failed';
	return items.every(({ state }) => state === 'done') ? 'ok' : 'partly';
}

/** For example "8 Läufe, 1 mit Problemen, 1 nicht gestartet" */
export function runsText(runs: ScheduleRun[]): string {
	const count = (outcome: ScheduleRun['outcome']) => runs.filter((run) => run.outcome === outcome).length;
	const [missed, bad] = [count('missed'), count('failed') + count('partly')];
	const ran = runs.length - missed;
	return [
		ran > 0 ? `${ran} ${ran === 1 ? 'Lauf' : 'Läufe'}` : '',
		ran === 0 ? '' : bad > 0 ? `${bad} mit Problemen` : 'keine Probleme',
		missed > 0 ? `${missed} nicht gestartet` : ''
	].filter(Boolean).join(', ');
}
