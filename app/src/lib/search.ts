import { t } from './i18n/index.ts';
import type { LogoName } from './service-marks.ts';
import type { PowerAction, Service } from './types.ts';

export type SearchEntry = {
	id: string;
	label: string;
	hint: string;
	icon: string;
	/** Shown instead of the icon */
	logo?: LogoName | null;
	words: string;
} & (
	| { kind: 'service'; vmid: number }
	| { kind: 'action'; vmid: number; title: string; action: PowerAction }
	/** Opens the page, because an update needs a choice first */
	| { kind: 'update'; vmid: number }
	| { kind: 'host'; name: string }
	| { kind: 'link'; url: string }
	| { kind: 'page'; path: 'start' | 'updates' | 'zeitplaene' | 'backups' | 'aufgaben' | 'speicher' | 'netzwerk' | 'einstellungen' | 'konto' | 'bericht' }
);

export function normalize(text: string): string {
	return text
		.toLowerCase()
		.replaceAll('ß', 'ss')
		.replace(/[äöü]/g, (c) => ({ ä: 'ae', ö: 'oe', ü: 'ue' })[c] ?? c)
		.normalize('NFD')
		.replace(/\p{M}/gu, '');
}

export function buildEntries(services: Service[], hosts: string[] = []): SearchEntry[] {
	const { menu, services: names } = t();
	const { words, ...text } = menu.search;
	const page = (path: Extract<SearchEntry, { kind: 'page' }>['path'], name: 'overview' | 'updates' | 'schedules' | 'backups' | 'tasks' | 'storage' | 'network' | 'settings' | 'account' | 'report', icon: string): SearchEntry =>
		({ kind: 'page', path, id: `p-${name}`, label: menu[name], hint: text.page, icon, words: words[name] });
	const pages = [
		page('start', 'overview', 'home'),
		page('updates', 'updates', 'box'),
		page('zeitplaene', 'schedules', 'box'),
		page('backups', 'backups', 'shield'),
		page('aufgaben', 'tasks', 'activity'),
		page('speicher', 'storage', 'drive'),
		page('netzwerk', 'network', 'network'),
		page('einstellungen', 'settings', 'box'),
		page('konto', 'account', 'key'),
		page('bericht', 'report', 'shield')
	];
	return [
		...services.map((s): SearchEntry => ({
			kind: 'service', vmid: s.vmid, id: `s-${s.vmid}`, label: s.title, hint: s.stateLabel, icon: s.icon, logo: s.logo,
			words: `${s.name} ${s.vmid} ${s.node}`
		})),
		...services.flatMap((s) => [
			...(s.link
				? [{ kind: 'link', url: s.link, id: `l-${s.vmid}`, label: names.card.openNamed(s.title), hint: text.newTab, icon: s.icon, logo: s.logo, words: s.name } as const]
				: []),
			...(s.update && !s.updating
				? [{ kind: 'update', vmid: s.vmid, id: `u-${s.vmid}`, label: names.card.updateNamed(s.title), hint: s.update.state === 'available' ? text.updateReady : text.update, icon: s.icon, logo: s.logo, words: `${s.name} ${words.update}` } as const]
				: []),
			...s.actions.map((action): SearchEntry => ({
				kind: 'action', vmid: s.vmid, title: s.title, action, id: `a-${s.vmid}-${action}`,
				label: names.power[action].of(s.title), hint: text.action, icon: s.icon,
				words: `${s.name} ${words[action]}`
			}))
		]),
		...hosts.map((name): SearchEntry => ({
			kind: 'host', name, id: `h-${name}`, label: name, hint: text.host, icon: 'drive', words: words.host
		})),
		...pages
	];
}

/** The parts of a name with hyphens count, and the whole name too. */
const wordsOf = (text: string): string[] => [...text.split(/[\s-]+/), ...text.split(/\s+/)];

/** Every typed word must start a word of the entry, or appear in its label. */
export function search(entries: SearchEntry[], query: string, limit = 9): SearchEntry[] {
	const typed = normalize(query).split(/\s+/).filter(Boolean);
	if (typed.length === 0) {
		return entries.filter((entry) => entry.kind === 'service' || entry.kind === 'host' || entry.kind === 'page').slice(0, 50);
	}
	return entries
		.map((entry, order) => {
			const label = normalize(entry.label);
			const labelWords = wordsOf(label);
			const words = wordsOf(normalize(entry.words));
			let score = 0;
			for (const part of typed) {
				if (labelWords.some((word) => word.startsWith(part))) score += 3;
				else if (words.some((word) => word.startsWith(part))) score += 2;
				else if (label.includes(part)) score += 1;
				else return { entry, order, score: 0 };
			}
			return { entry, order, score: score + (label.startsWith(typed[0] ?? '') ? 1 : 0) };
		})
		.filter(({ score }) => score > 0)
		.sort((a, b) => b.score - a.score || a.order - b.order)
		.slice(0, limit)
		.map(({ entry }) => entry);
}
