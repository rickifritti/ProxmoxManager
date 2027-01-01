import { formatDuration, formatMoment } from './format.ts';
import { t, type Texts } from './i18n/index.ts';
import type { Attempt, BackupInfo, FailedJob, Forecast, RunOutcome, Tone } from './types.ts';

/** One sentence about the state of the backups. */
export function backupText(info: BackupInfo, now = Date.now() / 1000): string {
	const { about, states } = t().backups;
	const { last, lastSuccess } = info;
	if (last && !last.ok) return about.failed(formatMoment(last.at));
	if (lastSuccess !== null) {
		const age = now - lastSuccess;
		return `${about.good(formatMoment(lastSuccess))}${age >= 2 * 86_400 ? ` (${about.ago(formatDuration(age))})` : ''}`;
	}
	if (info.exempt) return about.exempt;
	if (info.missing && last) return about.gone(formatMoment(last.at));
	if (info.newUntil) return about.new(formatMoment(info.newUntil));
	if (info.tone === 'unknown') return info.label === states.unknown ? about.unreadable : about.reading;
	return about.none;
}

/** So many days are shown as dots */
export const BACKUP_DAYS = 14;

/** The last days, today at the end. Each one is a Unix time in seconds at noon, which exists also when the clocks change. */
const lastDays = (now: Date): number[] =>
	Array.from({ length: BACKUP_DAYS }, (_, index) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - (BACKUP_DAYS - 1 - index), 12).getTime() / 1000);
const dayOf = (at: number) => new Date(at * 1000).toDateString();

export interface BackupDay {
	at: number;
	/** null: no backup was found on that day */
	last: Attempt | null;
}

/** The last backup of a day decides, like it does for the state of the service. */
export function backupDays(tries: Attempt[], now = new Date()): BackupDay[] {
	const results = new Map(tries.toSorted((a, b) => a.at - b.at).map((entry) => [dayOf(entry.at), entry]));
	return lastDays(now).map((at) => ({ at, last: results.get(dayOf(at)) ?? null }));
}

/** What is known about the backups of one service. unsure: its host cannot be read now. */
export interface BackupRow {
	vmid: number;
	title: string;
	tries: Attempt[];
	unsure: boolean;
}

export interface BackupNight {
	at: number;
	outcome: RunOutcome;
	good: BackupRow[];
	failed: { row: BackupRow; error: string }[];
	/** No backup was found on that day */
	without: BackupRow[];
	unsure: BackupRow[];
	jobs: FailedJob[];
}

/** The same days for all services together */
export function backupNights(rows: BackupRow[], failedJobs: FailedJob[], now = new Date()): BackupNight[] {
	const perRow = rows.map((row) => ({ row, days: backupDays(row.tries, now) }));
	return lastDays(now).map((at, index) => {
		const all = perRow.map(({ row, days }) => ({ row, last: days[index]!.last }));
		const good = all.filter(({ last }) => last?.ok).map(({ row }) => row);
		const failed = all.flatMap(({ row, last }) => (last && !last.ok ? [{ row, error: last.error ?? '' }] : []));
		const missing = all.filter(({ last }) => last === null).map(({ row }) => row);
		const jobs = failedJobs.filter((job) => dayOf(job.at) === dayOf(at));
		const trouble = failed.length + jobs.length > 0;
		return {
			at,
			outcome: trouble ? (good.length > 0 ? 'partly' : 'failed') : good.length > 0 ? 'ok' : 'nothing',
			good,
			failed,
			without: missing.filter((row) => !row.unsure),
			unsure: missing.filter((row) => row.unsure),
			jobs
		};
	});
}

/** null if the message is not known */
export function knownBackupReason(error: string): string | null {
	const key = reasons.find(([pattern]) => pattern.test(error))?.[1];
	return key ? t().backups.reasons[key] : null;
}

const reasons: [RegExp, keyof Texts['backups']['reasons']][] = [
	[/snapshot feature is not available/i, 'noSnapshot'],
	[/interrupted by signal|aborted|unexpected status/i, 'aborted'],
	[/no space left|not enough (free )?space|out of space|disk quota/i, 'full'],
	[/\block(ed)?\b/i, 'locked'],
	[
		/not online|not available|could not (activate|get) storage|unable to activate|mount error|stale file|no route to host|connection (refused|timed out)|storage .* does not exist/i,
		'storage'
	]
];

export const backupReason = (error: string): string => knownBackupReason(error) ?? t().backups.reasons.other;

const order: Tone[] = ['bad', 'warn', 'unknown', 'good', 'off'];
export const byBackupUrgency = (a: BackupInfo, b: BackupInfo): number =>
	order.indexOf(a.tone) - order.indexOf(b.tone) || (a.lastSuccess ?? 0) - (b.lastSuccess ?? 0);

export function forecastText(forecast: Forecast | undefined): string {
	const text = t().storage.forecast;
	if (!forecast || forecast.kind === 'unknown') return text.unknown;
	if (forecast.kind === 'steady') return text.steady;
	const { days } = forecast;
	if (days < 2) return text.tomorrow;
	return days < 14 ? text.days(days) : days < 70 ? text.weeks(Math.round(days / 7)) : text.months(Math.round(days / 30.4));
}

/** The helper writes this to every snapshot, always in German and with the old name of the app. */
export const HELPER_NOTE = 'Vor dem Update angelegt von ProxmoxManager';
export const snapshotNote = (description: string): string => (description.trim() === HELPER_NOTE ? t().service.backups.byHelper : description);
