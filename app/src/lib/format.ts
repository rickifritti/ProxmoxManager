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
