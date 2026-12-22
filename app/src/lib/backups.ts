import { formatDuration, formatMoment } from './format.ts';
import type { BackupInfo, Forecast, Tone } from './types.ts';

/** One sentence about the state of the backups. */
export function backupText(info: BackupInfo, now = Date.now() / 1000): string {
	const { last, lastSuccess } = info;
	if (last && !last.ok) return `Letzter Versuch: ${formatMoment(last.at)}, fehlgeschlagen`;
	if (lastSuccess !== null) {
		const age = now - lastSuccess;
		return `Letztes Backup: ${formatMoment(lastSuccess)}, erfolgreich${age >= 2 * 86_400 ? ` (vor ${formatDuration(age)})` : ''}`;
	}
	if (info.exempt) return 'Wird nicht gemeldet, weil du es so eingestellt hast.';
	if (info.tone === 'unknown') {
		return info.label === 'Unbekannt' ? 'Der Host gibt seine Protokolle gerade nicht heraus.' : 'Die App liest gerade die Protokolle.';
	}
	return 'Noch kein Backup gefunden';
}

const reasons: [RegExp, string][] = [
	[/snapshot feature is not available/i, 'Dieser Dienst kann keine Snapshots, zum Beispiel wegen eines eingebundenen Ordners.'],
	[/interrupted by signal|aborted|unexpected status/i, 'Der Vorgang wurde abgebrochen.'],
	[/no space left|not enough (free )?space|out of space|disk quota/i, 'Der Speicher ist voll.'],
	[/\block(ed)?\b/i, 'Der Dienst war gesperrt, weil gerade etwas anderes lief.'],
	[
		/not online|not available|could not (activate|get) storage|unable to activate|mount error|stale file|no route to host|connection (refused|timed out)|storage .* does not exist/i,
		'Der Speicher für Backups war nicht erreichbar.'
	]
];

export const backupReason = (error: string): string =>
	reasons.find(([pattern]) => pattern.test(error))?.[1] ?? 'Proxmox hat einen Fehler gemeldet.';

const order: Tone[] = ['bad', 'warn', 'unknown', 'good', 'off'];
export const byBackupUrgency = (a: BackupInfo, b: BackupInfo): number =>
	order.indexOf(a.tone) - order.indexOf(b.tone) || (a.lastSuccess ?? 0) - (b.lastSuccess ?? 0);

export function forecastText(forecast: Forecast | undefined): string {
	if (!forecast || forecast.kind === 'unknown') return 'Für eine Prognose fehlen noch Daten.';
	if (forecast.kind === 'steady') return 'Wird in den nächsten 12 Monaten voraussichtlich nicht voll.';
	const { days } = forecast;
	if (days < 2) return 'Ist voraussichtlich morgen voll, wenn es so weitergeht.';
	const span =
		days < 14 ? `${days} Tagen` : days < 70 ? `${Math.round(days / 7)} Wochen` : `${Math.round(days / 30.4)} Monaten`;
	return `In etwa ${span} voll, wenn es so weitergeht.`;
}
