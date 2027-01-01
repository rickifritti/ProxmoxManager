import { BlockList, isIP } from 'node:net';
import { t, toLanguage } from '../../i18n/index.ts';
import { isIconName } from '../../icon-names.ts';
import { isBackupChoice, isUpdateKind } from '../../updates.ts';
import { readAppleKey, type AppleKey } from './phones.ts';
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
	if (kind !== 'mayBeOff' && kind !== 'noBackup') return { ok: false, message: t().services.refused.noSetting };
	if (vmids.length === 0 || vmids.includes(undefined)) return { ok: false, message: t().services.refused.pickOne };
	return { ok: true, value: { kind, vmids: vmids as number[], on: form.get('on') === '1' } };
}

/** Only web addresses. Anything else, such as javascript:, would run in the browser. */
export function parseLink(raw: string): Parsed<string | null> {
	if (raw === '') return { ok: true, value: null };
	const withScheme = /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(raw) ? raw : `http://${raw}`;
	const url = URL.canParse(withScheme) ? new URL(withScheme) : null;
	if (!url || !['http:', 'https:'].includes(url.protocol) || raw.length > 500) {
		return { ok: false, message: t().service.refused.link };
	}
	if (url.username || url.password) {
		return { ok: false, message: t().service.refused.linkLogin };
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

export function parseChoice(form: FormData): Parsed<BackupChoice> {
	const choice = form.get('backup');
	return isBackupChoice(choice) ? { ok: true, value: choice } : { ok: false, message: t().updates.refused.pickBackup };
}

export function parseBackup(form: FormData): Parsed<{ kind: UpdateKind; choice: BackupChoice; remember: boolean }> {
	const kind = form.get('kind');
	if (!isUpdateKind(kind)) return { ok: false, message: t().updates.refused.pickKind };
	const choice = parseChoice(form);
	if (!choice.ok) return choice;
	return { ok: true, value: { kind, choice: choice.value, remember: form.get('remember') === 'on' } };
}

export interface BulkRequest {
	kind: UpdateKind;
	picks: { vmid: number; choice: BackupChoice }[];
	onError: OnError;
}

/** The ticked containers, each with its own backup choice. */
export function parseBulk(form: FormData): Parsed<BulkRequest> {
	const kind = form.get('kind');
	if (!isUpdateKind(kind)) return { ok: false, message: t().updates.refused.pickKind };
	const picks: BulkRequest['picks'] = [];
	for (const raw of new Set(form.getAll('vmid').map(String))) {
		const vmid = parseVmid(raw);
		const choice = form.get(`backup-${raw}`);
		if (!vmid) return { ok: false, message: t().updates.refused.unknownService };
		if (!isBackupChoice(choice)) return { ok: false, message: t().updates.refused.pickEachBackup };
		picks.push({ vmid, choice });
	}
	if (picks.length === 0) return { ok: false, message: t().updates.refused.pickFirst };
	const onError = form.get('onError');
	if (onError !== 'continue' && onError !== 'stop') return { ok: false, message: t().updates.refused.pickOnError };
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
	if (!isUpdateKind(kind)) return no(t().updates.refused.pickKind);
	const repeat = form.get('repeat');
	if (repeat !== 'daily' && repeat !== 'weekly' && repeat !== 'monthly') return no(t().schedules.refused.pickRepeat);
	const day = (name: string, max: number): number | null => {
		const raw = text(form, name);
		return /^\d{1,2}$/.test(raw) && Number(raw) >= 1 && Number(raw) <= max ? Number(raw) : null;
	};
	const weekday = day('weekday', 7);
	const monthday = day('monthday', 28);
	if (repeat === 'weekly' && !weekday) return no(t().schedules.refused.pickWeekday);
	if (repeat === 'monthly' && !monthday) return no(t().schedules.refused.pickMonthday);
	const time = text(form, 'time');
	if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return no(t().schedules.refused.pickTime);
	const zone = text(form, 'zone') || Intl.DateTimeFormat().resolvedOptions().timeZone;
	if (!isZone(zone)) return no(t().schedules.refused.unknownZone);
	const onError = form.get('onError');
	if (onError !== 'continue' && onError !== 'stop') return no(t().updates.refused.pickOnError);
	const backup = form.get('backup');
	if (backup !== 'service' && backup !== 'snapshot' && backup !== 'backup' && backup !== 'none') return no(t().schedules.refused.pickBackup);
	const scope = form.get('scope');
	if (scope !== 'all' && scope !== 'some') return no(t().updates.refused.pickKind);
	const vmids = [...new Set(form.getAll('vmid').map(String))].map(parseVmid);
	if (scope === 'some' && (vmids.length === 0 || vmids.includes(undefined))) return no(t().schedules.refused.pickContainer);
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

/** People copy the whole file, sometimes with spaces around it. The name of the file contains the ID of the key. */
export function parseAppleKey(form: FormData): Parsed<AppleKey> {
	const { refused } = t().notify.phone;
	const [key, keyId, teamId] = [text(form, 'key'), text(form, 'keyId').toUpperCase(), text(form, 'teamId').toUpperCase()];
	if (key.length > 2_000 || !readAppleKey(key)) return { ok: false, message: refused.key };
	if (![keyId, teamId].every((id) => /^[A-Z0-9]{10}$/.test(id))) return { ok: false, message: refused.ids };
	return { ok: true, value: { key, keyId, teamId } };
}

/** The container itself and addresses that only exist on one cable. A message there would never reach a phone. */
const own = new BlockList();
own.addSubnet('0.0.0.0', 8);
own.addSubnet('127.0.0.0', 8);
own.addSubnet('169.254.0.0', 16);
own.addAddress('::', 'ipv6');
own.addAddress('::1', 'ipv6');
own.addSubnet('fe80::', 10, 'ipv6');

/** `host` comes from a URL, which already turns other spellings such as 0x7f.1 into the usual one. */
export function isOwnAddress(host: string): boolean {
	const name = host.replace(/^\[|\]$/g, '').replace(/\.$/, '');
	if (name === 'localhost' || name.endsWith('.localhost')) return true;
	const family = isIP(name);
	// This also finds IPv4 addresses inside of IPv6, such as ::ffff:127.0.0.1.
	return family !== 0 && own.check(name, family === 6 ? 'ipv6' : 'ipv4');
}

export function parseNotify(form: FormData, origin: string): Parsed<Pick<NotifySettings, 'server' | 'kinds' | 'language' | 'recovered' | 'neutral' | 'link' | 'quiet' | 'zone'>> {
	const no = (message: string) => ({ ok: false, message }) as const;
	const raw = text(form, 'server');
	const server = raw.length <= 200 && URL.canParse(raw) ? new URL(raw) : null;
	if (!server || !['http:', 'https:'].includes(server.protocol) || server.username || server.password || server.pathname !== '/' || server.search || server.hash) {
		return no(t().notify.refused.server);
	}
	if (isOwnAddress(server.hostname)) return no(t().notify.refused.ownAddress);
	const zone = text(form, 'zone') || Intl.DateTimeFormat().resolvedOptions().timeZone;
	if (!isZone(zone)) return no(t().schedules.refused.unknownZone);
	const language = toLanguage(text(form, 'language'));
	if (!language) return no(t().notify.refused.language);
	const [from, to] = [text(form, 'from'), text(form, 'to')];
	const isQuiet = form.get('quiet') === 'on';
	if (isQuiet && ![from, to].every((time) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time))) return no(t().notify.refused.quiet);
	if (isQuiet && from === to) return no(t().notify.refused.sameTime);
	return {
		ok: true,
		value: {
			server: server.origin,
			kinds: [...new Set(form.getAll('kind').filter(isNotifyKind))],
			language,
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
		return { ok: false, message: t().service.refused.name };
	}
	const icon = text(form, 'icon');
	if (icon !== '' && !isIconName(icon)) return { ok: false, message: t().service.refused.icon };
	const link = parseLink(text(form, 'link'));
	if (!link.ok) return link;
	const check = parseLink(text(form, 'checkUrl'));
	if (!check.ok || (check.value && !internalAddress(check.value))) {
		return { ok: false, message: t().service.refused.check };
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
		return { ok: false, message: t().settings.poolLimit.wrong };
	}
	return { ok: true, value };
}

export function parseDays(form: FormData, name: 'snapshotDays' | 'backupDays'): Parsed<number> {
	const raw = text(form, name);
	const value = Number(raw);
	if (!/^\d{1,2}$/.test(raw) || value < 1 || value > 90) {
		return { ok: false, message: t().settings.wrongDays };
	}
	return { ok: true, value };
}
