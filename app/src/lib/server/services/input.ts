import { isIconName } from '../../icon-names.ts';
import { isBackupChoice, isUpdateKind } from '../../updates.ts';
import { isNotifyKind, type NotifySettings } from '../../notifications.ts';
import type { BackupChoice, OnError, QuietKind, ScheduleSpec, ServiceSettings, UpdateKind } from '../../types.ts';

export type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

const text = (form: FormData, name: string): string => {
	const value = form.get(name);
	return typeof value === 'string' ? value.trim() : '';
};

export function parseVmid(raw: string): number | undefined {
	if (!/^[1-9]\d{2,8}$/.test(raw)) return undefined;
	return Number(raw);
}

/** Which services the user wants that way, see QuietKind */
export function parseQuiet(form: FormData): Parsed<{ kind: QuietKind; vmids: number[]; on: boolean }> {
	const kind = form.get('quiet');
	const vmids = form.getAll('vmid').map((raw) => parseVmid(String(raw)));
	if (kind !== 'mayBeOff' && kind !== 'noBackup') return { ok: false, message: 'Diese Einstellung gibt es nicht.' };
	if (vmids.length === 0 || vmids.includes(undefined)) return { ok: false, message: 'Wähle mindestens einen Dienst.' };
	return { ok: true, value: { kind, vmids: vmids as number[], on: form.get('on') === '1' } };
}

/** Only web addresses. Anything else, such as javascript:, would run in the browser. */
export function parseLink(raw: string): Parsed<string | null> {
	if (raw === '') return { ok: true, value: null };
	const withScheme = /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(raw) ? raw : `http://${raw}`;
	const url = URL.canParse(withScheme) ? new URL(withScheme) : null;
	if (!url || !['http:', 'https:'].includes(url.protocol) || raw.length > 500) {
		return { ok: false, message: 'Der Link muss eine Webadresse sein, zum Beispiel http://192.168.1.20:8096.' };
	}
	if (url.username || url.password) {
		return { ok: false, message: 'Der Link darf keine Zugangsdaten enthalten.' };
	}
	return { ok: true, value: url.href };
}

/**
 * The helper only asks addresses in the home network, given as an IP. Returns
 * null for anything else, which means that there is no check.
 */
export function internalAddress(raw: string | null): string | null {
	if (!raw || !URL.canParse(raw)) return null;
	const url = new URL(raw);
	const host = url.hostname;
	const isPrivate =
		/^(10\.\d+|192\.168|172\.(1[6-9]|2\d|3[01]))\.\d+\.\d+$/.test(host) || /^\[f[cd][0-9a-f:]+\]$/.test(host);
	return isPrivate && !url.username && !url.password ? url.href : null;
}

export function parseBackup(form: FormData): Parsed<{ kind: UpdateKind; choice: BackupChoice; remember: boolean }> {
	const kind = form.get('kind');
	if (!isUpdateKind(kind)) return { ok: false, message: 'Wähle, was aktualisiert werden soll.' };
	const choice = form.get('backup');
	if (!isBackupChoice(choice)) return { ok: false, message: 'Wähle, wie vor dem Update gesichert wird.' };
	return { ok: true, value: { kind, choice, remember: form.get('remember') === 'on' } };
}

export interface BulkRequest {
	kind: UpdateKind;
	picks: { vmid: number; choice: BackupChoice }[];
	onError: OnError;
}

/** The ticked containers, each with its own backup choice. */
export function parseBulk(form: FormData): Parsed<BulkRequest> {
	const kind = form.get('kind');
	if (!isUpdateKind(kind)) return { ok: false, message: 'Wähle, was aktualisiert werden soll.' };
	const picks: BulkRequest['picks'] = [];
	for (const raw of new Set(form.getAll('vmid').map(String))) {
		const vmid = parseVmid(raw);
		const choice = form.get(`backup-${raw}`);
		if (!vmid) return { ok: false, message: 'Einen der gewählten Dienste gibt es nicht.' };
		if (!isBackupChoice(choice)) return { ok: false, message: 'Wähle für jeden Dienst, wie vorher gesichert wird.' };
		picks.push({ vmid, choice });
	}
	if (picks.length === 0) return { ok: false, message: 'Wähle zuerst, was aktualisiert werden soll.' };
	const onError = form.get('onError');
	if (onError !== 'continue' && onError !== 'stop') return { ok: false, message: 'Wähle, was bei einem Fehler passiert.' };
	return { ok: true, value: { kind, picks, onError } };
}

const isZone = (zone: string): boolean => {
	try {
		return zone.length <= 60 && Boolean(new Intl.DateTimeFormat('de-DE', { timeZone: zone }));
	} catch {
		return false;
	}
};

export function parseSchedule(form: FormData): Parsed<ScheduleSpec> {
	const no = (message: string) => ({ ok: false, message }) as const;
	const kind = form.get('kind');
	if (!isUpdateKind(kind)) return no('Wähle, was aktualisiert werden soll.');
	const repeat = form.get('repeat');
	if (repeat !== 'daily' && repeat !== 'weekly' && repeat !== 'monthly') return no('Wähle, wie oft der Zeitplan läuft.');
	const day = (name: string, max: number): number | null => {
		const raw = text(form, name);
		return /^\d{1,2}$/.test(raw) && Number(raw) >= 1 && Number(raw) <= max ? Number(raw) : null;
	};
	const weekday = day('weekday', 7);
	const monthday = day('monthday', 28);
	if (repeat === 'weekly' && !weekday) return no('Wähle einen Wochentag.');
	if (repeat === 'monthly' && !monthday) return no('Wähle einen Tag zwischen 1 und 28.');
	const time = text(form, 'time');
	if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return no('Gib eine Uhrzeit an, zum Beispiel 04:00.');
	const zone = text(form, 'zone') || Intl.DateTimeFormat().resolvedOptions().timeZone;
	if (!isZone(zone)) return no('Die Zeitzone ist unbekannt.');
	const onError = form.get('onError');
	if (onError !== 'continue' && onError !== 'stop') return no('Wähle, was bei einem Fehler passiert.');
	const backup = form.get('backup');
	if (backup !== 'service' && backup !== 'snapshot' && backup !== 'backup' && backup !== 'none') return no('Wähle, wie vorher gesichert wird.');
	const scope = form.get('scope');
	if (scope !== 'all' && scope !== 'some') return no('Wähle, was aktualisiert werden soll.');
	const vmids = [...new Set(form.getAll('vmid').map(String))].map(parseVmid);
	if (scope === 'some' && (vmids.length === 0 || vmids.includes(undefined))) return no('Wähle mindestens einen Container.');
	return {
		ok: true,
		value: {
			kind, repeat, weekday: weekday ?? 7, monthday: monthday ?? 1, time, zone, backup, onError,
			// The form only offers it then.
			autoRollback: form.get('autoRollback') === 'on' && kind === 'app' && (backup === 'snapshot' || backup === 'service'),
			vmids: scope === 'all' ? null : vmids.filter((vmid) => vmid !== undefined)
		}
	};
}

export function parseNotify(form: FormData, origin: string): Parsed<Pick<NotifySettings, 'server' | 'kinds' | 'recovered' | 'neutral' | 'link' | 'quiet' | 'zone'>> {
	const no = (message: string) => ({ ok: false, message }) as const;
	const raw = text(form, 'server');
	const server = raw.length <= 200 && URL.canParse(raw) ? new URL(raw) : null;
	if (!server || !['http:', 'https:'].includes(server.protocol) || server.username || server.password || server.pathname !== '/' || server.search || server.hash) {
		return no('Der Server muss so aussehen: https://ntfy.sh');
	}
	const zone = text(form, 'zone') || Intl.DateTimeFormat().resolvedOptions().timeZone;
	if (!isZone(zone)) return no('Die Zeitzone ist unbekannt.');
	const [from, to] = [text(form, 'from'), text(form, 'to')];
	const isQuiet = form.get('quiet') === 'on';
	if (isQuiet && ![from, to].every((time) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time))) return no('Gib für die Ruhezeit zwei Uhrzeiten an, zum Beispiel 22:00 und 07:00.');
	if (isQuiet && from === to) return no('Anfang und Ende der Ruhezeit sind gleich.');
	return {
		ok: true,
		value: {
			server: server.origin,
			kinds: [...new Set(form.getAll('kind').filter(isNotifyKind))],
			recovered: form.get('recovered') === 'on',
			neutral: form.get('neutral') === 'on',
			link: form.get('link') === 'on' ? origin : null,
			quiet: isQuiet ? { from, to } : null,
			zone
		}
	};
}

export function parseServiceSettings(form: FormData): Parsed<ServiceSettings> {
	const displayName = text(form, 'displayName');
	if (displayName.length > 60) {
		return { ok: false, message: 'Der Name darf höchstens 60 Zeichen lang sein.' };
	}
	const icon = text(form, 'icon');
	if (icon !== '' && !isIconName(icon)) return { ok: false, message: 'Dieses Icon gibt es nicht.' };
	const link = parseLink(text(form, 'link'));
	if (!link.ok) return link;
	const check = parseLink(text(form, 'checkUrl'));
	if (!check.ok || (check.value && !internalAddress(check.value))) {
		return {
			ok: false,
			message: 'Die Adresse für den Funktionscheck braucht eine IP aus dem Heimnetz, zum Beispiel http://192.168.1.20:8096.'
		};
	}
	return {
		ok: true,
		value: {
			displayName: displayName || null,
			icon: icon || null,
			link: link.value,
			favorite: form.get('favorite') === 'on',
			mayBeOff: form.get('mayBeOff') === 'on',
			checkUrl: check.value,
			noBackup: form.get('noBackup') === 'on'
		}
	};
}

export function parsePoolLimit(form: FormData): Parsed<number> {
	const raw = text(form, 'poolLimit');
	const value = Number(raw);
	if (!/^\d{2}$/.test(raw) || value < 50 || value > 95) {
		return { ok: false, message: 'Der Grenzwert muss zwischen 50 und 95 Prozent liegen.' };
	}
	return { ok: true, value };
}

export function parseDays(form: FormData, name: 'snapshotDays' | 'backupDays'): Parsed<number> {
	const raw = text(form, name);
	const value = Number(raw);
	if (!/^\d{1,2}$/.test(raw) || value < 1 || value > 90) {
		return { ok: false, message: 'Wähle zwischen 1 und 90 Tagen.' };
	}
	return { ok: true, value };
}
