import { randomInt, randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { DEFAULT_SERVER, defaultKinds, type NotifyKind, type NotifyLogEntry, type NotifySettings } from '../../notifications.ts';
import { BACKGROUND, language, t, toLanguage } from '../../i18n/index.ts';
import { keep, pack, show, type Kept } from '../../i18n/kept.ts';
import { minuteOfDay, scheduleTitle } from '../../schedules.ts';
import type { AttentionItem, BackupInfo, BulkRun, HostUpdate, OsInfo, Overview, Problem, Schedule, SecurityInfo, SelfUpdateView, Service } from '../../types.ts';
import { resultText } from '../../updates.ts';
import { getSetting, setSetting } from '../db/settings.ts';
import { problemsText } from './health.ts';

/** A short restart is no outage. */
export const DELAY = 3 * 60;
/** How long a problem has to be gone before the same one counts as new */
const SETTLE = 3 * 60;
/** A level right at the limit goes up and down all the time. */
const SETTLE_STORAGE = 3600;
/** News nobody could be told about for this long is not news anymore. */
const EVENT_TTL = 2 * 86_400;
const JOB_TTL = 30 * 86_400;
const MOST_RETRY = 30 * 60;
const TIMEOUT_MS = 10_000;

export interface Message {
	title: string;
	text: string;
	/** 1 to 5, as ntfy counts */
	priority: number;
	/** ntfy shows it as an emoji */
	tag: string;
	/** Path in the app */
	path: string;
}
type Tone = 'bad' | 'warn' | 'info';

/** Something that is the case right now */
export interface Finding {
	/** The same for as long as it is the same problem */
	key: string;
	kind: NotifyKind;
	tone: Tone;
	title: string;
	text: string;
	path: string;
	/** Only noted, because another message covers it */
	covered?: boolean;
}
/** Why a finding is not there anymore. "unsure": it may well still be the case. */
export type Absence = 'fixed' | 'gone' | 'unsure';
export interface Look {
	findings: Finding[];
	absent: (key: string) => Absence;
}

const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
export const newTopic = () => `pm-${Array.from({ length: 24 }, () => alphabet[randomInt(alphabet.length)]).join('')}`;

export function getNotifySettings(db: DatabaseSync): NotifySettings {
	const standard: NotifySettings = {
		enabled: false, topic: '', server: DEFAULT_SERVER, tested: false, kinds: defaultKinds, language: BACKGROUND, recovered: false, neutral: false, link: null, quiet: null, zone: 'UTC'
	};
	const saved = JSON.parse(getSetting(db, 'notify') ?? '{}') as Partial<NotifySettings>;
	return { ...standard, ...saved, language: toLanguage(saved.language) ?? BACKGROUND };
}
/** The first time, the messages get the language of the person who switches them on. Nothing changes for those who had them before v1.1.0. */
export function startLanguage(db: DatabaseSync): void {
	if (!getSetting(db, 'notify')) changeNotifySettings(db, { language: language() });
}
export function switchOn(db: DatabaseSync): NotifySettings {
	startLanguage(db);
	return changeNotifySettings(db, { enabled: true });
}
export function changeNotifySettings(db: DatabaseSync, change: Partial<NotifySettings>): NotifySettings {
	const next = { ...getNotifySettings(db), ...change };
	if (!next.topic) next.topic = newTopic();
	setSetting(db, 'notify', JSON.stringify(next));
	return next;
}

export class NotifyError extends Error {
	readonly kept: Kept;
	constructor(message: Kept) {
		super(show(message));
		this.kept = message;
	}
}

/** Sends to ntfy. Throws NotifyError with a text for the user. */
export async function sendToNtfy(settings: Pick<NotifySettings, 'server' | 'topic' | 'link'>, message: Message, load: typeof fetch = fetch): Promise<void> {
	let response: Response;
	try {
		response = await load(new URL('/', settings.server), {
			method: 'POST',
			redirect: 'error',
			headers: { 'content-type': 'application/json', 'user-agent': 'notify' },
			body: JSON.stringify({
				topic: settings.topic,
				title: message.title,
				message: message.text,
				priority: message.priority,
				tags: [message.tag],
				...(settings.link ? { click: new URL(message.path, settings.link).href } : {})
			}),
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
	} catch {
		throw new NotifyError(keep((x) => x.notify.failed.unreachable));
	}
	await response.body?.cancel();
	if (response.ok) return;
	if (response.status === 429) throw new NotifyError(keep((x) => x.notify.failed.tooMany));
	if (response.status === 401 || response.status === 403) throw new NotifyError(keep((x) => x.notify.failed.login));
	throw new NotifyError(keep((x) => x.notify.failed.rejected(response.status)));
}

/** Addresses stay at home, no matter where a text comes from. */
const withoutIps = (text: string) => text.replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, '…');

/** One message for everything that is due, so that a bad night does not ring ten times. */
export function compose(rows: Pick<Finding, 'kind' | 'tone' | 'title' | 'text' | 'path'>[], neutral: boolean): Message {
	const { push } = t().notify;
	const first = rows[0]!;
	const about = rows.filter((row) => row.tone !== 'info').map((row) => Number(/^\/dienst\/(\d+)$/.exec(row.path)?.[1]) || null);
	const problems = about.length;
	const isBad = rows.some((row) => row.tone === 'bad');
	const onlyNew = rows.every((row) => row.kind === 'newUpdates' || row.kind === 'newVersion');
	const onlyServices = rows.every((row) => row.kind === 'newUpdates');
	const look = {
		priority: isBad ? 4 : problems > 0 ? 3 : 2,
		tag: isBad ? 'rotating_light' : problems > 0 ? 'warning' : onlyNew ? 'arrow_up' : 'white_check_mark',
		path: rows.every((row) => row.path === first.path) ? first.path : onlyServices ? '/updates' : '/'
	};
	const summary =
		problems > 0 ? problemsText(about)
		: onlyNew ? push.newUpdates(rows.length)
		: push.news;
	if (neutral) return { ...look, title: 'Undryx Server', text: `${summary}.` };
	if (rows.length === 1) return { ...look, title: withoutIps(first.title), text: withoutIps(first.text) };
	const shown = rows.slice(0, 10).map((row) => `• ${row.title}`);
	if (rows.length > shown.length) shown.push(push.more(rows.length - shown.length));
	return { ...look, title: summary, text: withoutIps(shown.join('\n')) };
}

export function isQuiet({ quiet, zone }: Pick<NotifySettings, 'quiet' | 'zone'>, at: number): boolean {
	if (!quiet) return false;
	const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
	const [now, from, to] = [minuteOfDay(at, zone), minutes(quiet.from), minutes(quiet.to)];
	return from <= to ? now >= from && now < to : now >= from || now < to;
}

interface Row extends Omit<Finding, 'covered'> {
	first_seen: number;
	gone_since: number | null;
	sent: number;
	event: number;
}

/** Throws NotifyError if nobody got it. The answer is a reason if only some did. */
export type Send = (settings: NotifySettings, message: Message) => Promise<unknown>;

export interface NotifierDeps {
	db: DatabaseSync;
	send: Send;
	/** Whether anybody is listening */
	isOn?: (settings: NotifySettings) => boolean;
	/** Unix time in seconds */
	now?: () => number;
	delay?: number;
}

/** Remembers what has been reported, so that each problem rings once. */
export function createNotifier({ db, send, isOn = ({ enabled, tested }) => enabled && tested, now = () => Math.floor(Date.now() / 1000), delay = DELAY }: NotifierDeps) {
	let retryAt = 0;
	let failures = 0;

	const rows = () => db.prepare('SELECT * FROM notify_state ORDER BY first_seen, rowid').all() as unknown as Row[];
	const drop = (key: string) => db.prepare('DELETE FROM notify_state WHERE key = ?').run(key);
	const insert = ({ key, kind, tone, title, text, path }: Finding, sent: boolean, event: boolean) =>
		db
			.prepare('INSERT INTO notify_state (key, kind, tone, title, text, path, first_seen, sent, event) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
			.run(key, kind, tone, title, text, path, now(), sent ? 1 : 0, event ? 1 : 0);

	const log = (): NotifyLogEntry[] => JSON.parse(getSetting(db, 'notify_log') ?? '[]') as NotifyLogEntry[];
	function record({ title, text }: Message, error: Kept | null, partly: Kept | null) {
		const [last, ...older] = log();
		// Repeated failures are one entry.
		const rest = last && error !== null && last.error !== null ? older : last ? [last, ...older] : [];
		setSetting(db, 'notify_log', JSON.stringify([{ at: now(), title, text, error: error && pack(error), partly: partly && pack(partly) } satisfies NotifyLogEntry, ...rest].slice(0, 5)));
	}
	async function deliver(settings: NotifySettings, message: Message, via = send): Promise<Kept | null> {
		let error: Kept | null = null;
		let partly: Kept | null = null;
		try {
			partly = ((await via(settings, message)) as Kept | null | undefined) ?? null;
		} catch (reason) {
			if (!(reason instanceof NotifyError)) console.error(reason);
			error = reason instanceof NotifyError ? reason.kept : keep((x) => x.notify.failed.other);
		}
		record(message, error, partly);
		return error;
	}

	function note({ findings, absent }: Look, settings: NotifySettings) {
		const known = new Map(rows().map((row) => [row.key, row]));
		for (const finding of findings) {
			const row = known.get(finding.key);
			known.delete(finding.key);
			if (!row) {
				insert(finding, finding.covered ?? false, false);
				continue;
			}
			// If it has become worse, that is worth a second message.
			const worse = row.tone === 'warn' && finding.tone === 'bad';
			db.prepare('UPDATE notify_state SET tone = ?, title = ?, text = ?, path = ?, gone_since = NULL, sent = ? WHERE key = ?').run(
				finding.tone, finding.title, finding.text, finding.path, worse ? 0 : row.sent, row.key
			);
		}
		for (const row of known.values()) {
			if (row.event) {
				if (now() - row.first_seen > EVENT_TTL) drop(row.key);
				continue;
			}
			const absence = absent(row.key);
			if (absence === 'unsure') {
				db.prepare('UPDATE notify_state SET gone_since = NULL WHERE key = ?').run(row.key);
				continue;
			}
			if (!row.sent) {
				drop(row.key);
				continue;
			}
			const since = row.gone_since ?? now();
			// Finished jobs never come back, but the helper may be silent for a while.
			const settle = row.key.startsWith('job-') ? JOB_TTL : row.kind === 'storage' ? SETTLE_STORAGE : SETTLE;
			if (now() - since < (delay === 0 ? 0 : settle)) {
				db.prepare('UPDATE notify_state SET gone_since = ? WHERE key = ?').run(since, row.key);
				continue;
			}
			drop(row.key);
			if (absence === 'fixed' && settings.recovered && settings.kinds.includes(row.kind)) {
				const { fixed } = t().notify.push;
				insert({ ...row, key: `event-${randomUUID()}`, tone: 'info', title: fixed.title(row.title), text: fixed.text }, false, true);
			}
		}
	}

	async function flush(settings: NotifySettings, present: Set<string>) {
		if (now() < retryAt || isQuiet(settings, now())) return;
		const due = rows().filter(
			(row) =>
				!row.sent && row.gone_since === null && settings.kinds.includes(row.kind) &&
				// Not while it is unclear, for example because the service is just being started
				(row.event || present.has(row.key)) &&
				(row.event || row.kind !== 'down' || now() - row.first_seen >= delay)
		);
		if (due.length === 0) return;
		const rank = { bad: 0, warn: 1, info: 2 };
		due.sort((a, b) => rank[a.tone] - rank[b.tone]);
		if ((await deliver(settings, compose(due, settings.neutral))) !== null) {
			retryAt = now() + Math.min(60 * 2 ** failures++, MOST_RETRY);
			return;
		}
		failures = 0;
		for (const row of due) {
			if (row.event) drop(row.key);
			else db.prepare('UPDATE notify_state SET sent = 1 WHERE key = ? AND tone = ?').run(row.key, row.tone);
		}
	}

	return {
		log,
		/** Compares with the last look and sends what is due. */
		async check(look: Look): Promise<void> {
			const settings = getNotifySettings(db);
			if (!isOn(settings)) return;
			note(look, settings);
			await flush(settings, new Set(look.findings.map((finding) => finding.key)));
		},
		/** Something that happened once. It goes out with the next check. */
		event(finding: Omit<Finding, 'key'>): void {
			const settings = getNotifySettings(db);
			if (!isOn(settings) || !settings.kinds.includes(finding.kind)) return;
			insert({ ...finding, key: `event-${randomUUID()}` }, false, true);
		},
		/** Returns the problem, or null if it was sent. Only ntfy has to be confirmed this way, phones with the app report themselves. */
		async test({ via = send, confirms = true }: { via?: Send; confirms?: boolean } = {}): Promise<Kept | null> {
			const settings = getNotifySettings(db);
			const error = await deliver(settings, {
				...t().notify.push.test, priority: 3, tag: 'white_check_mark', path: '/'
			}, via);
			if (error === null) {
				retryAt = failures = 0;
				// The address may have been changed in the meantime.
				const current = getNotifySettings(db);
				if (confirms && current.topic === settings.topic && current.server === settings.server) changeNotifySettings(db, { tested: true });
			}
			return error;
		},
		/** Settings have changed, so waiting for the next attempt makes no sense anymore. */
		retryNow() {
			retryAt = failures = 0;
		},
		forget() {
			db.exec('DELETE FROM notify_state');
			retryAt = failures = 0;
		},
		forgetLog: () => setSetting(db, 'notify_log', '[]')
	};
}
export type Notifier = ReturnType<typeof createNotifier>;

export interface LookInput {
	items: AttentionItem[];
	services: Service[];
	overview: Pick<Overview, 'nodes' | 'poolErrors' | 'quorate'>;
	backups: Record<number, BackupInfo>;
	unreadableHosts: string[];
	/** Packages of the container that the app runs in */
	ownSystem?: OsInfo | null;
	/** The holes that the waiting updates close. null: not wanted, so nobody was asked. */
	security?: { os: Record<number, SecurityInfo>; apps: Record<number, SecurityInfo>; own: SecurityInfo | null; hosts: HostUpdate[] } | null;
}

const pathOf = (target: AttentionItem['target']): string =>
	target.kind === 'service' ? `/dienst/${target.vmid}`
	: target.kind === 'storage' ? '/speicher'
	: target.kind === 'backups' ? '/backups'
	: target.kind === 'schedules' ? '/zeitplaene'
	: '/';

const PROXMOX = 'proxmox';

/** The holes in there that are already used for attacks, each with what it is in */
function exploitedIn(info: SecurityInfo | null | undefined): Map<string, string> {
	const found = new Map<string, string>();
	if (info?.state !== 'ready') return found;
	for (const { title, holes, kernel } of info.changes) {
		// A container uses the kernel of its host.
		if (!kernel) for (const { id, exploited } of holes ?? []) if (exploited && !found.has(id)) found.set(id, title);
	}
	return found;
}
/** Whether a hole that is not in there is really closed */
const isSure = (info: SecurityInfo | null | undefined) => info?.state === 'ready' && info.exploitedKnown && !info.offline && info.missing === 0;

/** Nothing is known about the rest, so only this is reported. */
export const lookAtProblem = (problem: Problem): Look => ({
	findings: [{ key: PROXMOX, kind: 'down', tone: 'bad', title: problem.title, text: t().notify.push.noConnection, path: '/' }],
	absent: () => 'unsure'
});

/** Turns what the start page knows into findings, and says what has really been fixed. */
export function lookAtHome({ items, services, overview, backups, unreadableHosts, ownSystem = null, security = null }: LookInput, run: BulkRun | null, own: SelfUpdateView | null = null): Look {
	const { push } = t().notify;
	const online = new Set(overview.nodes.filter((node) => node.online).map((node) => node.name));
	const byVmid = new Map(services.map((service) => [service.vmid, service]));
	const findings: Finding[] = [];
	const covered = new Set(run?.schedule ? run.items.map((item) => item.vmid) : []);

	for (const item of items) {
		const { id, tone, title, text, target } = item;
		const add = (kind: NotifyKind, key = id, extra: Partial<Finding> = {}) => findings.push({ key, kind, tone, title, text, path: pathOf(target), ...extra });
		if (id === 'quorum' || id.startsWith('node-')) add('down');
		else if (id.startsWith('service-') && target.kind === 'service') {
			const status = byVmid.get(target.vmid)?.status;
			if (status === 'running') add('storage', `${id}-disk`);
			else add('down', `${id}-${status === 'stopped' ? 'down' : 'unknown'}`);
		} else if (id.startsWith('pool-')) add('storage');
		else if (id.startsWith('backup-job-')) add('backup');
		// The message at the end of the schedule names these. But a service that is down cannot wait for that.
		else if (id.startsWith('job-')) add('update', id, { covered: tone !== 'bad' && target.kind === 'service' && covered.has(target.vmid) });
		else if (id.startsWith('schedule-')) add('update');
	}
	const osOf = (service: Service) => (service.isOwn ? ownSystem : service.os);
	for (const service of services) {
		const { vmid, title, node, update } = service;
		const os = osOf(service);
		const path = `/dienst/${vmid}`;
		// The start page counts these together, which would hide that another one has failed.
		const info = backups[vmid];
		if (online.has(node) && (info?.tone === 'bad' || info?.tone === 'warn')) {
			findings.push({
				key: `backup-${vmid}`, kind: 'backup', tone: info.tone, path,
				title: info.tone === 'bad' ? push.backupFailed(title) : info.lastSuccess !== null ? push.oldBackup(title) : info.missing ? push.goneBackup(title) : push.noBackup(title),
				text: info.lastSuccess === null ? push.noOlderBackup : push.olderBackup
			});
		}
		if (update?.state === 'available') {
			findings.push({ key: `new-app-${vmid}-${update.latest}`, kind: 'newUpdates', tone: 'info', title: push.newVersion(title, String(update.latest)), text: push.installed(String(update.installed)), path });
		}
		if (os?.state === 'available') {
			findings.push({ key: `new-os-${vmid}`, kind: 'newUpdates', tone: 'info', title: push.osUpdate(title), text: push.packages(os.packages), path });
		}
	}

	const securityOf = (service: Service, kind: 'app' | 'os') =>
		kind === 'app' ? security?.apps[service.vmid] : service.isOwn ? security?.own : security?.os[service.vmid];
	const addExploited = (key: string, name: string, path: string, info: SecurityInfo | null | undefined, text: (where: string) => string) => {
		for (const [id, where] of exploitedIn(info)) {
			findings.push({ key: `exploited-${key}-${id}`, kind: 'exploited', tone: 'bad', title: push.exploited(name, id), text: text(where), path });
		}
	};
	for (const service of services) {
		addExploited(`app-${service.vmid}`, service.title, `/dienst/${service.vmid}`, securityOf(service, 'app'), () => push.closedByApp);
		addExploited(`os-${service.vmid}`, service.title, `/dienst/${service.vmid}`, securityOf(service, 'os'), push.closedByOs);
	}
	for (const host of security?.hosts ?? []) addExploited(`node-${host.name}`, host.name, '/updates?art=os', host.security, push.closedByHost);

	const latest = own?.newer[0];
	if (own && latest && !own.later) {
		const helper = own.newer.some((release) => release.helper) ? ` ${push.agentsToo}` : '';
		findings.push({ key: `new-self-${latest.version}`, kind: 'newVersion', tone: 'info', title: push.newVersion('Undryx Server', latest.version), text: `${push.installed(own.version)}${helper}`, path: '/' });
	}

	function exploitedAbsent(kind: string, place: string): Absence {
		if (!security) return 'gone';
		const service = kind === 'node' ? undefined : byVmid.get(Number(place));
		if (kind === 'node' ? !overview.nodes.some((node) => node.name === place) : !service) return 'gone';
		if (!online.has(service?.node ?? place)) return 'unsure';
		const host = security.hosts.find(({ name }) => name === place);
		const waiting = service ? (kind === 'app' ? service.update : osOf(service)) : host?.os;
		if (waiting?.state === 'current') return 'fixed';
		if (waiting?.state !== 'available') return 'unsure';
		return isSure(service ? securityOf(service, kind as 'app' | 'os') : host?.security) ? 'fixed' : 'unsure';
	}

	function absent(key: string): Absence {
		const [, kind, place] = /^exploited-(app|os|node)-(.+)-CVE-\d+-\d+$/.exec(key) ?? [];
		if (kind && place) return exploitedAbsent(kind, place);
		if (key === PROXMOX) return 'fixed';
		if (key === 'quorum') return overview.quorate ? 'fixed' : 'unsure';
		const [, vmid] = /^(?:service|backup|new-app|new-os)-(\d+)(?:-|$)/.exec(key) ?? [];
		if (vmid) {
			const service = byVmid.get(Number(vmid));
			if (!service) return 'gone';
			if (!online.has(service.node)) return 'unsure';
			if (key.startsWith('new-')) {
				const info = key.startsWith('new-app-') ? service.update : osOf(service);
				return info?.state === 'checking' || info?.state === 'unknown' ? 'unsure' : 'gone';
			}
			if (key.startsWith('backup-')) {
				const info = backups[service.vmid];
				return info?.tone === 'good' ? 'fixed' : info?.exempt || info?.newUntil ? 'gone' : 'unsure';
			}
			if (service.status === 'unknown' || service.busy || service.updating) return 'unsure';
			if (service.status === 'running') return 'fixed';
			// Switched off on purpose. That says nothing about how full its disk is.
			return key.endsWith('-disk') ? 'unsure' : 'gone';
		}
		if (key.startsWith('node-')) {
			const name = key.slice('node-'.length);
			return online.has(name) ? 'fixed' : overview.nodes.some((node) => node.name === name) ? 'unsure' : 'gone';
		}
		if (key.startsWith('pool-')) {
			const silent = [...overview.nodes.filter((node) => !node.online).map((node) => node.name), ...overview.poolErrors.map(({ node }) => node)];
			return silent.some((node) => key.startsWith(`pool-${node}-`) || key === `pool-error-${node}`) ? 'unsure' : 'fixed';
		}
		if (key.startsWith('backup-job-')) {
			const name = key.slice('backup-job-'.length);
			return online.has(name) && !unreadableHosts.includes(name) ? 'fixed' : 'unsure';
		}
		return 'gone';
	}
	return { findings, absent };
}

/** What to say about a schedule that has just ended. null if the user stopped it. */
export function scheduleNews(run: BulkRun, schedule: Schedule | undefined): Omit<Finding, 'key'> | null {
	if (!run.schedule || run.cancelled) return null;
	const { push } = t().notify;
	const failed = run.items.filter((item) => item.state !== 'done' || item.problem);
	const missed = failed.map((item) => (item.state === 'rolled_back' ? push.oldVersionRuns(item.title) : item.title));
	const name = `${schedule ? `${scheduleTitle(schedule)} ` : ''}(${t().updates.kinds[run.kind]})`;
	const base = { text: `${name}: ${resultText(run.items)}.`, path: '/updates' };
	if (missed.length === 0) return { ...base, kind: 'scheduleOk', tone: 'info', title: push.scheduleDone };
	const [only] = failed;
	const title = failed.length === 1 && only?.state === 'rolled_back' ? push.rolledBack(only.title) : push.scheduleFailed;
	return { ...base, kind: 'update', tone: 'warn', title, text: `${base.text} ${push.notWorked(missed.join(', '))}` };
}
