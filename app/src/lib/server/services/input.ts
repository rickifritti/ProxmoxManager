import { isIconName } from '../../icon-names.ts';
import { isBackupChoice } from '../../updates.ts';
import type { BackupChoice, ServiceSettings } from '../../types.ts';

export type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

const text = (form: FormData, name: string): string => {
	const value = form.get(name);
	return typeof value === 'string' ? value.trim() : '';
};

export function parseVmid(raw: string): number | undefined {
	if (!/^[1-9]\d{2,8}$/.test(raw)) return undefined;
	return Number(raw);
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

export function parseBackup(form: FormData): Parsed<{ choice: BackupChoice; remember: boolean }> {
	const choice = form.get('backup');
	if (!isBackupChoice(choice)) return { ok: false, message: 'Wähle, wie vor dem Update gesichert wird.' };
	return { ok: true, value: { choice, remember: form.get('remember') === 'on' } };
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
			checkUrl: check.value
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
