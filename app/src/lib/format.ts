import { dayMonth, locale, t } from './i18n/index.ts';

/** A number with at most so many digits after the point */
export const formatNumber = (value: number, digits = 0): string =>
	new Intl.NumberFormat(locale(), { maximumFractionDigits: digits }).format(value);

const formatWith = (options: Intl.DateTimeFormatOptions, date: Date | number) => new Intl.DateTimeFormat(locale(), options).format(date);
const clock = { hour: '2-digit', minute: '2-digit' } as const;

export function formatBytes(bytes: number | null): string {
	if (bytes === null) return t().general.unknown;
	const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
	let value = bytes;
	let unit = 0;
	while (value >= 1024 && unit < units.length - 1) {
		value /= 1024;
		unit++;
	}
	return `${formatNumber(value, value < 10 && unit > 0 ? 1 : 0)} ${units[unit]}`;
}

export const formatRate = (bytesPerSecond: number) => `${formatBytes(bytesPerSecond)}/s`;

export function formatPercent(share: number | null): string {
	if (share === null) return t().general.unknown;
	return t().general.percent(formatNumber(share * 100, share < 0.1 ? 1 : 0));
}

export function formatDuration(seconds: number | null): string {
	const { unknown, duration } = t().general;
	if (seconds === null) return unknown;
	const minutes = Math.floor(seconds / 60);
	const hours = Math.floor(minutes / 60);
	const days = Math.floor(hours / 24);
	if (days >= 2) return duration.days(days);
	if (hours >= 2) return duration.hours(hours);
	if (minutes >= 2) return duration.minutes(minutes);
	return duration.now;
}

export function formatDate(unixSeconds: number | null): string {
	if (unixSeconds === null) return t().general.unknown;
	return formatWith({ dateStyle: 'medium', timeStyle: 'short' }, unixSeconds * 1000);
}

export const share = (used: number | null, size: number | null): number | null =>
	used !== null && size ? used / size : null;

export const guestKind = (type: 'lxc' | 'qemu') => (type === 'lxc' ? t().general.container : t().general.vm);

export function formatSpan(seconds: number): string {
	const { span } = t().general;
	if (seconds < 60) return span.seconds(Math.max(1, Math.round(seconds)));
	const minutes = Math.round(seconds / 60);
	return minutes < 60 ? span.minutes(minutes) : span.hours(Math.floor(minutes / 60), minutes % 60);
}

/** "17:20" today, "21.12., 17:20" before */
export function formatShortDate(unixSeconds: number): string {
	const date = new Date(unixSeconds * 1000);
	const today = date.toDateString() === new Date().toDateString();
	return formatWith(today ? clock : { ...dayMonth(), ...clock }, date);
}

export const formatTime = (unixSeconds: number): string => formatWith(clock, unixSeconds * 1000);

/** "Heute", "Gestern" or "Dienstag, 22.12." */
export function formatDay(unixSeconds: number, now = new Date()): string {
	const date = new Date(unixSeconds * 1000);
	const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
	if (date.toDateString() === now.toDateString()) return t().general.today;
	if (date.toDateString() === yesterday.toDateString()) return t().general.yesterday;
	return formatWith({ weekday: 'long', ...dayMonth() }, date);
}

/** "heute, 03:12", "gestern, 03:12" or "20.12., 18:40" */
export function formatMoment(unixSeconds: number): string {
	const date = new Date(unixSeconds * 1000);
	const yesterday = new Date();
	yesterday.setDate(yesterday.getDate() - 1);
	if (date.toDateString() === new Date().toDateString()) return t().general.todayAt(formatTime(unixSeconds));
	if (date.toDateString() === yesterday.toDateString()) return t().general.yesterdayAt(formatTime(unixSeconds));
	return formatShortDate(unixSeconds);
}
