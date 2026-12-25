const number = (digits: number) =>
	new Intl.NumberFormat('de-DE', { maximumFractionDigits: digits });

export function formatBytes(bytes: number | null): string {
	if (bytes === null) return 'unbekannt';
	const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
	let value = bytes;
	let unit = 0;
	while (value >= 1024 && unit < units.length - 1) {
		value /= 1024;
		unit++;
	}
	return `${number(value < 10 && unit > 0 ? 1 : 0).format(value)} ${units[unit]}`;
}

export const formatRate = (bytesPerSecond: number) => `${formatBytes(bytesPerSecond)}/s`;

export function formatPercent(share: number | null): string {
	if (share === null) return 'unbekannt';
	return `${number(share < 0.1 ? 1 : 0).format(share * 100)} %`;
}

export function formatDuration(seconds: number | null): string {
	if (seconds === null) return 'unbekannt';
	const minutes = Math.floor(seconds / 60);
	const hours = Math.floor(minutes / 60);
	const days = Math.floor(hours / 24);
	if (days >= 2) return `${days} Tagen`;
	if (hours >= 2) return `${hours} Stunden`;
	if (minutes >= 2) return `${minutes} Minuten`;
	return 'gerade eben';
}

export function formatDate(unixSeconds: number | null): string {
	if (unixSeconds === null) return 'unbekannt';
	return new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' }).format(
		unixSeconds * 1000
	);
}

export const share = (used: number | null, size: number | null): number | null =>
	used !== null && size ? used / size : null;

export const guestKind = (type: 'lxc' | 'qemu') => (type === 'lxc' ? 'Container' : 'VM');

export function formatSpan(seconds: number): string {
	if (seconds < 60) return `${Math.max(1, Math.round(seconds))} Sek.`;
	const minutes = Math.round(seconds / 60);
	return minutes < 60 ? `${minutes} Min.` : `${Math.floor(minutes / 60)} Std. ${minutes % 60} Min.`;
}

/** "17:20" today, "21.12., 17:20" before */
export function formatShortDate(unixSeconds: number): string {
	const date = new Date(unixSeconds * 1000);
	const time = { hour: '2-digit', minute: '2-digit' } as const;
	const today = date.toDateString() === new Date().toDateString();
	return new Intl.DateTimeFormat(
		'de-DE',
		today ? time : { day: 'numeric', month: 'numeric', ...time }
	).format(date);
}

export const formatTime = (unixSeconds: number): string =>
	new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' }).format(unixSeconds * 1000);

/** "Heute", "Gestern" or "Dienstag, 22.12." */
export function formatDay(unixSeconds: number, now = new Date()): string {
	const date = new Date(unixSeconds * 1000);
	const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
	if (date.toDateString() === now.toDateString()) return 'Heute';
	if (date.toDateString() === yesterday.toDateString()) return 'Gestern';
	return new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'numeric' }).format(date);
}

/** "heute, 03:12", "gestern, 03:12" or "20.12., 18:40" */
export function formatMoment(unixSeconds: number): string {
	const date = new Date(unixSeconds * 1000);
	const yesterday = new Date();
	yesterday.setDate(yesterday.getDate() - 1);
	const time = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' }).format(date);
	if (date.toDateString() === new Date().toDateString()) return `heute, ${time}`;
	if (date.toDateString() === yesterday.toDateString()) return `gestern, ${time}`;
	return formatShortDate(unixSeconds);
}
