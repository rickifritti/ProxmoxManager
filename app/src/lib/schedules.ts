import { dayMonth, locale } from './i18n/index.ts';
import type { ScheduleSpec } from './types.ts';

export const weekdays = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

/** For example "Jeden Sonntag, 04:00" */
export function scheduleTitle({ repeat, weekday, monthday, time }: Pick<ScheduleSpec, 'repeat' | 'weekday' | 'monthday' | 'time'>): string {
	const day = repeat === 'daily' ? 'Jeden Tag' : repeat === 'weekly' ? `Jeden ${weekdays[weekday - 1]}` : `Am ${monthday}. jedes Monats`;
	return `${day}, ${time}`;
}

/** What the clock in this time zone shows, read as if it were UTC. In milliseconds. */
function wallClock(ms: number, zone: string): number {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric'
	}).formatToParts(ms);
	const get = (type: string) => Number(parts.find((part) => part.type === type)!.value);
	return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
}

/** Minutes since midnight, on the clock of this time zone. `at` is Unix time in seconds. */
export function minuteOfDay(at: number, zone: string): number {
	const clock = new Date(wallClock(at * 1000, zone));
	return clock.getUTCHours() * 60 + clock.getUTCMinutes();
}

/** The first time after `after` that fits, both as Unix time in seconds. */
export function nextRun(spec: Pick<ScheduleSpec, 'repeat' | 'weekday' | 'monthday' | 'time' | 'zone'>, after: number): number {
	const [hour = 0, minute = 0] = spec.time.split(':').map(Number);
	const today = new Date(wallClock(after * 1000, spec.zone));
	for (let offset = 0; offset <= 62; offset++) {
		const day = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + offset, hour, minute));
		if (spec.repeat === 'weekly' && (day.getUTCDay() || 7) !== spec.weekday) continue;
		if (spec.repeat === 'monthly' && day.getUTCDate() !== spec.monthday) continue;
		// Twice, because the first guess may be on the other side of a clock change.
		let at = day.getTime();
		for (let i = 0; i < 2; i++) at = day.getTime() - (wallClock(at, spec.zone) - at);
		if (at / 1000 > after) return at / 1000;
	}
	throw new Error('Kein passender Tag gefunden');
}

/** "So., 27.12., 04:00", on the clock of the schedule */
export const formatRun = (at: number, zone: string): string =>
	new Intl.DateTimeFormat(locale(), { timeZone: zone, weekday: 'short', ...dayMonth(), hour: '2-digit', minute: '2-digit' }).format(at * 1000);
