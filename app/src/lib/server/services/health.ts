import { t } from '../../i18n/index.ts';
import { availableActions } from '../../power.ts';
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
import { formatPercent } from '../../format.ts';
import { POOL_BAD, poolShare } from '../../storage.ts';
import { guessApp } from './known-apps.ts';

export const DISK_WARN = 0.9;
export const DISK_BAD = 0.97;

export const diskShare = (guest: Guest): number | null =>
	guest.disk !== null && guest.maxDisk ? guest.disk / guest.maxDisk : null;

function state(guest: Guest, mayBeOff: boolean): { tone: Tone; stateLabel: string } {
	const names = t().services.state;
	if (guest.status === 'unknown') return { tone: 'unknown', stateLabel: names.unknown };
	if (guest.status === 'stopped') {
		return guest.autostart && !mayBeOff
			? { tone: 'bad', stateLabel: names.down }
			: { tone: 'off', stateLabel: names.off };
	}
	const disk = diskShare(guest);
	if (disk !== null && disk >= DISK_WARN) {
		return { tone: disk >= DISK_BAD ? 'bad' : 'warn', stateLabel: names.diskFull };
	}
	return { tone: 'good', stateLabel: names.running };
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

/** The installer gives the container this name. It is older than the name of the app. */
const OWN_NAMES = ['undryx-server', 'proxmoxmanager'];

const quiet: ServiceContext = { isOwn: false, nodeOnline: true, busy: null, turnedOff: false };

export function toService(
	guest: Guest,
	settings: ServiceSettings | undefined,
	context: ServiceContext = quiet
): Service {
	const { isOwn, busy, turnedOff, update = null, os = null, updating = null } = context;
	const guess = guessApp(guest.name, guest.type);
	const mayBeOff = settings?.mayBeOff ?? false;
	const icon = settings?.icon ?? guess.icon;
	return {
		...guest,
		title: settings?.displayName ?? (isOwn && OWN_NAMES.includes(guest.name) ? 'Undryx Server' : guess.title),
		icon,
		logo: icon !== guess.icon ? null : isOwn ? 'proxmoxmanager' : guess.logo,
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
			? { tone: 'off' as const, stateLabel: `${(busy ? t().services.power[busy] : t().services.jobs[updating!]).busy} …` }
			: state(guest, mayBeOff || turnedOff))
	};
}

/** Lists everything the user should look at, most urgent first. */
export function assess(
	overview: Overview,
	services: Service[],
	poolLimitPercent: number
): AttentionItem[] {
	const text = t().messages;
	const items: AttentionItem[] = [];
	const offline = new Set(overview.nodes.filter((node) => !node.online).map((node) => node.name));

	if (overview.quorate === false) {
		items.push({
			id: 'quorum',
			tone: 'bad',
			...text.quorum,
			target: { kind: 'proxmox' }
		});
	}
	for (const name of offline) {
		const affected = services.filter((service) => service.node === name).length;
		items.push({
			id: `node-${name}`,
			tone: 'bad',
			title: text.hostOffline.title(name),
			text: text.hostOffline.text(affected),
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
				title: text.unknown.title(service.title),
				text: text.unknown.text(service.node),
				target
			});
		} else if (service.status === 'stopped' && service.tone === 'bad') {
			items.push({
				id,
				tone: 'bad',
				title: text.down.title(service.title),
				text: text.down.text,
				target,
				quiet: { kind: 'mayBeOff', vmids: [service.vmid] }
			});
		} else if (service.tone === 'warn' || service.tone === 'bad') {
			items.push({
				id,
				tone: service.tone,
				title: text.disk.title(service.title),
				text: text.disk.text(formatPercent(diskShare(service) ?? 0)),
				target
			});
		}
	}
	for (const pool of overview.pools) {
		const { share: highest, meta } = poolShare(pool);
		if (highest * 100 < poolLimitPercent) continue;
		items.push({
			id: `pool-${pool.node}-${pool.vg}-${pool.name}`,
			tone: highest >= POOL_BAD ? 'bad' : 'warn',
			title: text.pool.title(pool.node),
			text: text.pool[meta ? 'meta' : 'data'](formatPercent(highest)),
			target: { kind: 'storage' }
		});
	}
	for (const { node } of overview.poolErrors) {
		items.push({
			id: `pool-error-${node}`,
			tone: 'warn',
			title: text.poolError.title(node),
			text: text.poolError.text,
			target: { kind: 'storage' }
		});
	}
	return byUrgency(items);
}

export const byUrgency = (items: AttentionItem[]) =>
	items.sort((a, b) => Number(b.tone === 'bad') - Number(a.tone === 'bad'));

/** One entry per problem: the VMID of the service it is about, or null for a host, a storage and the like. */
export function problemsText(vmids: (number | null)[]): string {
	const { problems, services } = t().messages.headline;
	return vmids.includes(null) ? problems(vmids.length) : services(new Set(vmids).size);
}

export function headline(items: AttentionItem[], serviceCount: number): string {
	if (items.length > 0) return problemsText(items.map(({ target }) => (target.kind === 'service' ? target.vmid : null)));
	return serviceCount === 0 ? t().messages.headline.nothing : t().messages.headline.good;
}
