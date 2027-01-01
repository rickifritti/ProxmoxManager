import { t } from './i18n/index.ts';
import { nextRun } from './schedules.ts';
import type { BulkItem, Repeat, RunOutcome, Schedule, ScheduleRun } from './types.ts';

const DAY = 86_400;
/** Where the present is, as a share of the width */
export const NOW_AT = 0.84;

/** How far back the axis goes, in seconds. About a dozen runs fit on it, no matter how often the schedule repeats. */
export const axisOf: Record<Repeat, { past: number }> = {
	daily: { past: 14 * DAY },
	weekly: { past: 12 * 7 * DAY },
	monthly: { past: 366 * DAY }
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

/** One broken update is enough for a failed run, even if the others went well. One that is done can still have a problem, such as a package source that was left out. */
export function outcomeOf(items: (Pick<BulkItem, 'state'> & { problem?: unknown })[]): RunOutcome {
	if (items.some(({ state }) => state === 'failed' || state === 'interrupted')) return 'failed';
	return items.every(({ state, problem }) => state === 'done' && !problem) ? 'ok' : 'partly';
}

/** For example "8 Läufe, 1 mit Problemen, 1 nicht gestartet" */
export function runsText(runs: ScheduleRun[]): string {
	const count = (outcome: ScheduleRun['outcome']) => runs.filter((run) => run.outcome === outcome).length;
	const [missed, bad] = [count('missed'), count('failed') + count('partly')];
	const ran = runs.length - missed;
	const { history } = t().schedules;
	return [
		ran > 0 ? history.runs(ran) : '',
		ran === 0 ? '' : bad > 0 ? history.withProblems(bad) : history.noProblems,
		missed > 0 ? history.missed(missed) : ''
	].filter(Boolean).join(', ');
}
