import { powerText } from './power.ts';
import type { PowerAction, Service } from './types.ts';

export type SearchEntry = {
	id: string;
	label: string;
	hint: string;
	icon: string;
	words: string;
} & (
	| { kind: 'service'; vmid: number }
	| { kind: 'action'; vmid: number; title: string; action: PowerAction }
	/** Opens the page, because an update needs a choice first */
	| { kind: 'update'; vmid: number }
	| { kind: 'host'; name: string }
	| { kind: 'link'; url: string }
	| { kind: 'page'; path: 'start' | 'updates' | 'zeitplaene' | 'backups' | 'aufgaben' | 'speicher' | 'netzwerk' | 'einstellungen' }
);

/** Other words people type for the same thing */
const synonyms: Record<PowerAction, string> = {
	start: 'an einschalten anschalten hochfahren',
	reboot: 'neustart neustarten restart reboot',
	shutdown: 'aus ausschalten ausmachen beenden shutdown',
	stop: 'aus abbrechen kill erzwingen'
};

export function normalize(text: string): string {
	return text
		.toLowerCase()
		.replaceAll('ß', 'ss')
		.replace(/[äöü]/g, (c) => ({ ä: 'ae', ö: 'oe', ü: 'ue' })[c] ?? c)
		.normalize('NFD')
		.replace(/\p{M}/gu, '');
}

export function buildEntries(services: Service[], hosts: string[] = []): SearchEntry[] {
	const pages: SearchEntry[] = [
		{ kind: 'page', path: 'start', id: 'p-start', label: 'Übersicht', hint: 'Seite', icon: 'home', words: 'start startseite' },
		{ kind: 'page', path: 'updates', id: 'p-updates', label: 'Updates', hint: 'Seite', icon: 'box', words: 'alle aktualisieren bulk upgrade mehrere' },
		{ kind: 'page', path: 'zeitplaene', id: 'p-schedules', label: 'Zeitpläne', hint: 'Seite', icon: 'box', words: 'automatisch geplant nachts cron updates' },
		{ kind: 'page', path: 'backups', id: 'p-backups', label: 'Backups', hint: 'Seite', icon: 'shield', words: 'sicherung ampel snapshot vzdump' },
		{ kind: 'page', path: 'aufgaben', id: 'p-tasks', label: 'Aufgaben', hint: 'Seite', icon: 'activity', words: 'tasks protokoll log verlauf' },
		{ kind: 'page', path: 'speicher', id: 'p-storage', label: 'Speicher', hint: 'Seite', icon: 'drive', words: 'platte pool festplatte storage' },
		{ kind: 'page', path: 'netzwerk', id: 'p-network', label: 'Netzwerk', hint: 'Seite', icon: 'network', words: 'netzplan ip adresse mac vlan bridge lan' },
		{ kind: 'page', path: 'einstellungen', id: 'p-settings', label: 'Einstellungen', hint: 'Seite', icon: 'box', words: 'dunkel hell technik abmelden settings benachrichtigungen ntfy push handy iphone' }
	];
	return [
		...services.map((s): SearchEntry => ({
			kind: 'service', vmid: s.vmid, id: `s-${s.vmid}`, label: s.title, hint: s.stateLabel, icon: s.icon,
			words: `${s.name} ${s.vmid} ${s.node}`
		})),
		...services.flatMap((s) => [
			...(s.link
				? [{ kind: 'link', url: s.link, id: `l-${s.vmid}`, label: `${s.title} öffnen`, hint: 'Neuer Tab', icon: s.icon, words: s.name } as const]
				: []),
			...(s.update && !s.updating
				? [{ kind: 'update', vmid: s.vmid, id: `u-${s.vmid}`, label: `${s.title} aktualisieren`, hint: s.update.state === 'available' ? 'Update da' : 'Update', icon: s.icon, words: `${s.name} update upgrade updaten` } as const]
				: []),
			...s.actions.map((action): SearchEntry => ({
				kind: 'action', vmid: s.vmid, title: s.title, action, id: `a-${s.vmid}-${action}`,
				label: `${s.title} ${powerText[action].label.toLowerCase()}`, hint: 'Aktion', icon: s.icon,
				words: `${s.name} ${synonyms[action]}`
			}))
		]),
		...hosts.map((name): SearchEntry => ({
			kind: 'host', name, id: `h-${name}`, label: name, hint: 'Host', icon: 'drive', words: 'host server proxmox netzwerk cpu ram'
		})),
		...pages
	];
}

/** Every typed word must start a word of the entry, or appear in its label. */
export function search(entries: SearchEntry[], query: string, limit = 9): SearchEntry[] {
	const typed = normalize(query).split(/\s+/).filter(Boolean);
	if (typed.length === 0) {
		return entries.filter((entry) => entry.kind === 'service' || entry.kind === 'host' || entry.kind === 'page').slice(0, 50);
	}
	return entries
		.map((entry, order) => {
			const label = normalize(entry.label);
			const labelWords = label.split(/[\s-]+/);
			const words = normalize(entry.words).split(/[\s-]+/);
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
