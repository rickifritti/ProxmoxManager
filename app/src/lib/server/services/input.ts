import { isIconName } from '../../icon-names.ts';
import type { ServiceSettings } from '../../types.ts';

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

export function parseServiceSettings(form: FormData): Parsed<ServiceSettings> {
	const displayName = text(form, 'displayName');
	if (displayName.length > 60) {
		return { ok: false, message: 'Der Name darf höchstens 60 Zeichen lang sein.' };
	}
	const icon = text(form, 'icon');
	if (icon !== '' && !isIconName(icon)) return { ok: false, message: 'Dieses Icon gibt es nicht.' };
	const link = parseLink(text(form, 'link'));
	if (!link.ok) return link;
	return {
		ok: true,
		value: {
			displayName: displayName || null,
			icon: icon || null,
			link: link.value,
			favorite: form.get('favorite') === 'on',
			mayBeOff: form.get('mayBeOff') === 'on'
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
