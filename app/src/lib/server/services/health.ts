import { availableActions, powerText } from '../../power.ts';
import type {
	AttentionItem,
	Guest,
	JobType,
	OsInfo,
	Overview,
	PowerAction,
	Service,
	ServiceSettings,
	Tone,
	UpdateInfo
} from '../../types.ts';
import { jobText } from '../../updates.ts';
import { formatPercent } from '../../format.ts';
import { guessApp } from './known-apps.ts';

export const DISK_WARN = 0.9;
export const DISK_BAD = 0.97;
export const POOL_BAD = 0.95;

export const diskShare = (guest: Guest): number | null =>
	guest.disk !== null && guest.maxDisk ? guest.disk / guest.maxDisk : null;

function state(guest: Guest, mayBeOff: boolean): { tone: Tone; stateLabel: string } {
	if (guest.status === 'unknown') return { tone: 'unknown', stateLabel: 'Unbekannt' };
	if (guest.status === 'stopped') {
		return guest.autostart && !mayBeOff
			? { tone: 'bad', stateLabel: 'Ausgefallen' }
			: { tone: 'off', stateLabel: 'Aus' };
	}
	const disk = diskShare(guest);
	if (disk !== null && disk >= DISK_WARN) {
		return { tone: disk >= DISK_BAD ? 'bad' : 'warn', stateLabel: 'Läuft, Platte fast voll' };
	}
	return { tone: 'good', stateLabel: 'Läuft' };
}

export interface ServiceContext {
	isOwn: boolean;
	nodeOnline: boolean;
	busy: PowerAction | null;
	/** The user switched it off in this app */
	turnedOff: boolean;
	update?: UpdateInfo | null;
	os?: OsInfo | null;
	updating?: JobType | null;
}

const quiet: ServiceContext = { isOwn: false, nodeOnline: true, busy: null, turnedOff: false };

export function toService(
	guest: Guest,
	settings: ServiceSettings | undefined,
	context: ServiceContext = quiet
): Service {
	const { isOwn, busy, turnedOff, update = null, os = null, updating = null } = context;
	const guess = guessApp(guest.name, guest.type);
	const mayBeOff = settings?.mayBeOff ?? false;
	return {
		...guest,
		title: settings?.displayName ?? guess.title,
		icon: settings?.icon ?? guess.icon,
		link: settings?.link ?? null,
		favorite: settings?.favorite ?? false,
		mayBeOff,
		isOwn,
		busy,
		update,
		os,
		updating,
		// Stopping a container in the middle of an update could break it.
		actions: updating ? [] : availableActions({ status: guest.status, ...context }),
		...(busy || updating
			? { tone: 'off' as const, stateLabel: `${busy ? powerText[busy].busy : jobText[updating!].busy} …` }
			: state(guest, mayBeOff || turnedOff))
	};
}

/** Lists everything the user should look at, most urgent first. */
export function assess(
	overview: Overview,
	services: Service[],
	poolLimitPercent: number
): AttentionItem[] {
	const items: AttentionItem[] = [];
	const offline = new Set(overview.nodes.filter((node) => !node.online).map((node) => node.name));

	if (overview.quorate === false) {
		items.push({
			id: 'quorum',
			tone: 'bad',
			title: 'Der Cluster hat keine Mehrheit',
			text: 'Zu viele Hosts fehlen. Bis sie zurück sind, lässt sich nichts starten oder ändern.',
			target: { kind: 'proxmox' }
		});
	}
	for (const name of offline) {
		const affected = services.filter((service) => service.node === name).length;
		items.push({
			id: `node-${name}`,
			tone: 'bad',
			title: `Host ${name} ist offline`,
			text:
				affected === 0
					? 'Darauf liegt kein Dienst.'
					: affected === 1
						? 'Ein Dienst darauf ist vermutlich nicht erreichbar.'
						: `${affected} Dienste darauf sind vermutlich nicht erreichbar.`,
			target: { kind: 'proxmox' }
		});
	}
	for (const service of services) {
		// Already covered by the message about the host, or about to change anyway.
		if (offline.has(service.node) || service.busy || service.updating) continue;
		const target = { kind: 'service', vmid: service.vmid } as const;
		const id = `service-${service.vmid}`;
		if (service.status === 'unknown') {
			items.push({
				id,
				tone: 'warn',
				title: `${service.title}: Zustand unbekannt`,
				text: `Host ${service.node} ist da, meldet aber keinen Zustand für diesen Dienst.`,
				target
			});
		} else if (service.status === 'stopped' && service.tone === 'bad') {
			items.push({
				id,
				tone: 'bad',
				title: `${service.title} läuft nicht`,
				text: 'Der Dienst soll automatisch starten, ist aber aus.',
				target
			});
		} else if (service.tone === 'warn' || service.tone === 'bad') {
			items.push({
				id,
				tone: service.tone,
				title: `${service.title}: Platte fast voll`,
				text: `${formatPercent(diskShare(service) ?? 0)} sind belegt. Ist sie voll, kann der Dienst ausfallen.`,
				target
			});
		}
	}
	for (const pool of overview.pools) {
		const data = pool.size > 0 ? pool.used / pool.size : 0;
		const meta = pool.metaSize > 0 ? pool.metaUsed / pool.metaSize : 0;
		const highest = Math.max(data, meta);
		if (highest * 100 < poolLimitPercent) continue;
		const what = meta > data ? 'Die Metadaten sind' : 'Der Speicher ist';
		items.push({
			id: `pool-${pool.node}-${pool.vg}-${pool.name}`,
			tone: highest >= POOL_BAD ? 'bad' : 'warn',
			title: `Speicher auf ${pool.node} wird knapp`,
			text: `${what} zu ${formatPercent(highest)} belegt. Ist der Pool voll, können alle Dienste darauf ausfallen.`,
			target: { kind: 'storage' }
		});
	}
	for (const { node } of overview.poolErrors) {
		items.push({
			id: `pool-error-${node}`,
			tone: 'warn',
			title: `Speicher auf ${node} nicht lesbar`,
			text: 'Der Füllstand des Thin-Pools ist gerade unbekannt.',
			target: { kind: 'storage' }
		});
	}
	return byUrgency(items);
}

export const byUrgency = (items: AttentionItem[]) =>
	items.sort((a, b) => Number(b.tone === 'bad') - Number(a.tone === 'bad'));

/** One entry per problem: the VMID of the service it is about, or null for a host, a storage and the like. */
export function problemsText(vmids: (number | null)[]): string {
	if (vmids.includes(null)) return vmids.length === 1 ? 'Ein Problem gefunden' : `${vmids.length} Probleme gefunden`;
	const count = new Set(vmids).size;
	return count === 1 ? 'Ein Dienst braucht dich' : `${count} Dienste brauchen dich`;
}

export function headline(items: AttentionItem[], serviceCount: number): string {
	if (items.length > 0) return problemsText(items.map(({ target }) => (target.kind === 'service' ? target.vmid : null)));
	return serviceCount === 0 ? 'Keine Dienste sichtbar' : 'Alles läuft';
}
