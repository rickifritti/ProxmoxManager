import type {
	Attempt,
	AttentionItem,
	BackupChoice,
	BackupInfo,
	BulkRun,
	ClusterNode,
	FailedJob,
	Forecast,
	Guest,
	GuestConfig,
	GuestInterface,
	HelpersView,
	HistoryPoint,
	HistoryRange,
	HostUpdate,
	Job,
	NodeDetails,
	NodeInterface,
	NoSnapshot,
	Operation,
	OsInfo,
	Overview,
	PowerAction,
	Problem,
	Result,
	Schedule,
	ScheduleRun,
	ScheduleSpec,
	SecurityInfo,
	SelfUpdateView,
	Service,
	Snapshot,
	Task,
	UpdateKind,
	UpdateSnapshot
} from '../../types.ts';
import { networkInterfaces } from 'node:os';
import { dirname, join } from 'node:path';
import { BACKUP_DAYS } from '../../backups.ts';
import { locale, t } from '../../i18n/index.ts';
import { inner, keep, show, showProblem, unpack, type Kept, type KeptProblem } from '../../i18n/kept.ts';
import { cached } from '../cache.ts';
import { inBackground, withLanguage } from '../language.ts';
import { getConfig } from '../config.ts';
import { getDb, openDatabase } from '../db/index.ts';
import { getAllServiceSettings, getBackupChoice, getBackupDays, getPoolLimit, getSkippedVersion, getSnapshotDays } from '../db/settings.ts';
import { createDemoSource, type DemoScenario } from '../proxmox/demo.ts';
import { createDemoHelper, demoProjects, demoReleases } from '../helper/demo.ts';
import { createRealHelper } from '../helper/real.ts';
import { translateLog } from '../helper/agent-text.ts';
import { HelperError, type HelperOrder, type HelperSource, type LogChunk } from '../helper/source.ts';
import { createRealSource } from '../proxmox/real.ts';
import { keptProblem, type ProxmoxSource } from '../proxmox/source.ts';
import { isConsole, powerActionOf } from '../../tasks.ts';
import { backupAttention, createBackups, type Backups } from './backups.ts';
import { createBulk, showRun, type Bulk, type BulkTarget } from './bulk.ts';
import { tidyUp, withSnapshot } from './cleanup.ts';
import { forecast } from './forecast.ts';
import { assess, byUrgency, headline, toService } from './health.ts';
import { internalAddress, type BulkRequest } from './input.ts';
import { explainHelperError } from './job-text.ts';
import { hostAddress, planNetwork, subnetOf, type NetworkPlan, type ServiceNetwork } from '../../network.ts';
import { isIpv4 } from '../../helper-commands.ts';
import { axisOf } from '../../schedule-axis.ts';
import { byHandOf, resultOf, resultText } from '../../updates.ts';
import { addDemoRuns } from './schedules-demo.ts';
import { needsExpert, type NotifyLogEntry, type NotifySettings } from '../../notifications.ts';
import { createDemoOwnSystem, createOwnSystem, type OwnSystem } from './own-system.ts';
import { changeNotifySettings, createNotifier, getNotifySettings, lookAtHome, lookAtProblem, newTopic, scheduleNews, sendToNtfy, startLanguage, switchOn, NotifyError, type Notifier, type Send } from './notify.ts';
import { addPhone, getAppleKey, hasPhoneOf, listPhones, removePhone, removePhoneOf, sendToPhones, setAppleKey, type AppleKey, type NewPhone, type Phone } from './phones.ts';
import { createSchedules, scheduledChoice, scheduleAttention, toRunItems, type LaunchResult, type Schedules } from './schedules.ts';
import { createPower, Refused, type Power } from './power.ts';
import { createAdvisories, type Advisories } from './advisories.ts';
import { createDemoReleases, createReleases } from './releases.ts';
import { createDemoSelfUpdate, createSelfUpdate, readRepo, type SelfUpdate } from './self-update.ts';
import { backupStorage, createUpdates, lastUpdate, type Updates } from './updates.ts';
import { demoWeb } from './vulnerabilities-demo.ts';
import { createVulnerabilities, type Vulnerabilities } from './vulnerabilities.ts';

let demoScenario: DemoScenario = 'problems';
export const getDemoScenario = () => demoScenario;
export function setDemoScenario(scenario: DemoScenario) {
	demoScenario = scenario;
	getPower().clear();
	getUpdates().clear();
	getBulk().clear();
	getBackups().clear();
	getSchedules().forgetResults();
	addDemoRuns(getSchedules());
	getNotifier().forget();
	getNotifier().forgetLog();
	selfUpdate = undefined;
	watchSoon();
	demo?.reset();
	demoHelper?.reset();
}

let demo: ReturnType<typeof createDemoSource> | undefined;
let forget = () => {};

let source: ProxmoxSource | undefined;
function getSource(): ProxmoxSource {
	if (!source) {
		const { proxmox } = getConfig();
		if (proxmox) {
			const real = createRealSource(proxmox);
			// Several open devices share one request to Proxmox.
			const overview = cached(5_000, real.overview);
			const tasks = cached(3_000, real.tasks);
			forget = () => {
				overview.clear();
				tasks.clear();
			};
			source = {
				...real,
				overview,
				tasks,
				withoutBackupJob: cached(60_000, real.withoutBackupJob),
				backupJobs: cached(60_000, real.backupJobs)
			};
		} else {
			source = demo = createDemoSource(getDemoScenario);
		}
	}
	return source;
}

let power: Power | undefined;
function getPower(): Power {
	power ??= createPower({
		source: getSource(),
		db: getDb(),
		ownVmid: getConfig().ownVmid,
		onChange: () => forget()
	});
	return power;
}

let demoHelper: ReturnType<typeof createDemoHelper> | undefined;

/** Used until the first helper is installed. */
const noHelper: HelperSource = (() => {
	const missing = () => Promise.reject(new HelperError('missing', 'HELPERS is empty'));
	return { has: () => false, address: () => null, sharesToken: () => false, build: missing, containers: missing, systems: missing, hostSystem: missing, backupFiles: missing, containerLog: missing, jobs: missing, log: missing, start: missing };
})();

let updates: Updates | undefined;
function getUpdates(): Updates {
	if (!updates) {
		const { helper, ownVmid, release } = getConfig();
		const db = getDb();
		getSource();
		if (demo) demoHelper = createDemoHelper(demo, getDemoScenario);
		updates = createUpdates({
			helper: demoHelper ?? (helper ? createRealHelper(helper) : noHelper),
			releases: demo ? createDemoReleases(demoReleases, demoProjects) : createReleases(db),
			db,
			ownVmid,
			helperBuild: release?.helperBuild ?? null,
			...(demo ? { jobsTtl: 0 } : {})
		});
	}
	return updates;
}

let ownSystem: OwnSystem | undefined;
function getOwnSystem(): OwnSystem {
	const { demo: isDemo, databasePath } = getConfig();
	return (ownSystem ??= isDemo
		? createDemoOwnSystem()
		: createOwnSystem({
				requestFile: join(dirname(databasePath), 'packages-request'),
				resultFile: '/run/proxmoxmanager-packages/result',
				packagesFile: '/var/lib/dpkg/status',
				unitFile: '/etc/systemd/system/proxmoxmanager-packages.path'
			}));
}

let vulnerabilities: Vulnerabilities | undefined;
function getVulnerabilities(): Vulnerabilities {
	getSource();
	return (vulnerabilities ??= createVulnerabilities(getDb(), demo ? demoWeb : fetch));
}

let advisories: Advisories | undefined;
/** The security holes that the waiting updates of the apps close, by VMID. This asks GitHub and CISA, so the same goes as for loadSecurity. */
export function loadAppSecurity(services: Service[]): Record<number, SecurityInfo> {
	const { exploited } = getVulnerabilities();
	const { view } = (advisories ??= createAdvisories(getDb(), exploited, demo ? demoWeb : fetch));
	return Object.fromEntries(
		services.flatMap((service) => {
			const project = service.update?.state === 'available' ? getUpdates().project(service) : null;
			return project && service.update?.state === 'available'
				? [[service.vmid, view({ ...project, title: service.title, from: service.update.installed, to: service.update.latest })]]
				: [];
		})
	);
}

/** The packages that wait on the Proxmox hosts themselves. `withSecurity` asks OSV.dev, see loadSecurity. */
export function loadHostUpdates(nodes: ClusterNode[], withSecurity: boolean): HostUpdate[] {
	return nodes
		.map(({ name, online }): HostUpdate => {
			if (!online) return { name, os: { state: 'unknown', reason: t().updates.reasons.hostOffline, enterprise: false }, restart: false, security: null };
			const { os, restart, raw } = getUpdates().hostOs(name);
			return { name, os, restart, security: withSecurity && raw && os.state === 'available' ? getVulnerabilities().view(raw) : null };
		})
		.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
}

/** The security holes that the waiting packages close, by VMID. This asks OSV.dev, so only call it for someone who has switched it on. */
export function loadSecurity(services: Service[]): Record<number, SecurityInfo> {
	const { view } = getVulnerabilities();
	return Object.fromEntries(
		services.flatMap((service) => {
			const system = service.os?.state === 'available' ? getUpdates().system(service) : undefined;
			return system ? [[service.vmid, view(system)]] : [];
		})
	);
}

/** The same for the container that the app itself runs in. null if nothing waits there. */
export function loadOwnSecurity(os: OsInfo | null): SecurityInfo | null {
	if (os?.state !== 'available') return null;
	const system = getOwnSystem().packages();
	return system ? getVulnerabilities().view(system) : { state: 'checking' };
}

/** Everything at once, for the messages. Answers with what is known and looks up the rest in the background. */
const loadAllSecurity = ({ services, overview, ownSystem }: Pick<HomeData, 'services' | 'overview' | 'ownSystem'>) => ({
	os: loadSecurity(services),
	apps: loadAppSecurity(services),
	own: loadOwnSecurity(ownSystem),
	hosts: loadHostUpdates(overview.nodes, true)
});

let backups: Backups | undefined;
function getBackups(): Backups {
	if (!backups) {
		const proxmox = getSource();
		// The demo makes up a new past each time it starts, so nothing of it is kept.
		backups = createBackups({ source: proxmox, db: demo ? openDatabase(':memory:') : getDb(), files: (node) => getUpdates().backupFiles(node) });
	}
	return backups;
}

/** For the queue. "busy" lets it wait for its turn instead of leaving the container out. */
async function sendReserved(node: string, order: HelperOrder): Promise<void> {
	if (getPower().active(order.vmid)) throw new HelperError('refused', 'A power action is running', 'busy');
	await getPower().reserve(order.vmid, async () => {
		await getUpdates().send(node, order);
		// From here on, everybody else sees the running job.
		await getUpdates().fetchJobs(node).catch(() => []);
	});
}

let bulk: Bulk | undefined;
function getBulk(): Bulk {
	bulk ??= createBulk({
		db: getDb(),
		updates: { prepare: getUpdates().prepare, fetchJobs: getUpdates().fetchJobs, send: sendReserved },
		lookup: bulkTarget,
		onEnd: (run) => {
			if (!run.schedule) return;
			getSchedules().record(run.schedule, 'done', keep(resultOf(run.items)), run.startedAt, toRunItems(run.items));
			const news = inPushLanguage(() => scheduleNews(showRun(run), getSchedules().list().find((entry) => entry.id === run.schedule)));
			if (news) getNotifier().event(news);
		}
	});
	return bulk;
}

let schedules: Schedules | undefined;
function getSchedules(): Schedules {
	schedules ??= createSchedules({ db: getDb(), launch: launchSchedule });
	return schedules;
}

let notifier: Notifier | undefined;
/** For everything that ends up in a message */
const inPushLanguage = <T>(run: () => T): T => withLanguage(getNotifySettings(getDb()).language, run);
const pretend: Send = () => Promise.resolve();
const viaNtfy: Send = (settings, message) => (getConfig().sendsMessages ? sendToNtfy(settings, message) : pretend(settings, message));
const viaApple: Send = (settings, message) => (getConfig().demo ? pretend(settings, message) : sendToPhones(getDb(), message, { relay: getConfig().relay }));
/** The demo sends nothing, so it needs no key. */
const canReachPhones = () => getConfig().demo || getConfig().relay !== null || getAppleKey(getDb()) !== null;
const usesPhones = () => canReachPhones() && listPhones(getDb()).length > 0;
const usesNtfy = ({ enabled, tested }: NotifySettings) => enabled && tested;
/** To ntfy and to the app. If one of them fails, it is not sent again, because the other phone would ring twice. */
const viaAll: Send = async (settings, message) => {
	const ways = [...(usesNtfy(settings) ? [viaNtfy] : []), ...(usesPhones() ? [viaApple] : [])];
	const results = await Promise.allSettled(ways.map((send) => send(settings, message)));
	const errors: unknown[] = results.flatMap((result) => (result.status === 'rejected' ? [result.reason] : []));
	const known = errors.find((error) => error instanceof NotifyError);
	if (errors.length > 0 && errors.length === ways.length) throw known ?? errors[0];
	return known?.kept ?? null;
};
function getNotifier(): Notifier {
	const isDemo = getConfig().demo;
	notifier ??= createNotifier({
		db: getDb(),
		send: viaAll,
		isOn: (settings) => usesNtfy(settings) || usesPhones(),
		// Nobody wants to wait in the demo.
		...(isDemo ? { delay: 0 } : {})
	});
	return notifier;
}

/** For problems that are remembered. The others use attempt(). */
async function tryTo<T>(load: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; problem: KeptProblem }> {
	try {
		return { ok: true, value: await load() };
	} catch (error) {
		return { ok: false, problem: keptProblem(error) };
	}
}
async function attempt<T>(load: () => Promise<T>): Promise<Result<T>> {
	const result = await tryTo(load);
	return result.ok ? result : { ok: false, problem: showProblem(result.problem) };
}

export interface HomeData {
	headline: string;
	items: AttentionItem[];
	services: Service[];
	overview: Overview;
	poolLimit: number;
	tasks: Task[];
	backups: Record<number, BackupInfo>;
	backupDays: number;
	/** Jobs that failed as a whole */
	failedJobs: FailedJob[];
	/** Hosts whose logs cannot be read right now */
	unreadableHosts: string[];
	/** How the last run of a schedule went, until the user puts it away */
	scheduled: { at: number; text: string; kind: UpdateKind } | null;
	/** Hosts whose helper does not belong to this release of the app */
	oldHelpers: string[];
	/** Waiting packages of the container that the app runs in. It only shows them. null if it cannot look. */
	ownSystem: OsInfo | null;
}

/** The overview, corrected for guests whose status has just changed. */
async function currentOverview(): Promise<Overview> {
	const proxmox = getSource();
	const overview = await proxmox.overview();
	const recent = getPower().recentlyChanged();
	if (recent.size === 0) return overview;
	const guests = await Promise.all(
		overview.guests.map(async (guest) => {
			if (!recent.has(guest.vmid)) return guest;
			try {
				const now = await proxmox.status(guest);
				if (now.status === guest.status) return guest;
				const empty = { cpu: null, mem: null, disk: null };
				return { ...guest, ...now, ...(now.status === 'running' ? {} : empty) };
			} catch {
				return guest;
			}
		})
	);
	return { ...overview, guests };
}

export const loadHome = (): Promise<Result<HomeData>> => attempt(readHome);

async function readHome(): Promise<HomeData> {
	const [overview, tasks] = await Promise.all([
		currentOverview(),
		// The page is still useful without the list of tasks.
		getSource()
			.tasks()
			.catch(() => [] as Task[])
	]);
	const onlineNames = overview.nodes.filter((node) => node.online).map((node) => node.name);
	await Promise.all([getUpdates().sync(onlineNames), getBackups().sync(onlineNames)]);
	const db = getDb();
	const settings = getAllServiceSettings(db);
	const poolLimit = getPoolLimit(db);
	const { ownVmid } = getConfig();
	const online = new Set(onlineNames);
	const turnedOff = getPower().turnedOff(overview.guests);
	const recent = getPower().recentlyChanged();
	const services = overview.guests
		.map((guest) => {
			// Actions started elsewhere count too, unless this app knows better.
			const other = recent.has(guest.vmid)
				? undefined
				: tasks.find((t) => t.state === 'running' && t.vmid === guest.vmid && powerActionOf(t));
			return toService(guest, settings.get(guest.vmid), {
				isOwn: guest.vmid === ownVmid,
				nodeOnline: online.has(guest.node),
				busy: getPower().active(guest.vmid)?.action ?? (other ? powerActionOf(other) : null),
				turnedOff: turnedOff.has(guest.vmid),
				update: getUpdates().info(guest),
				os: getUpdates().os(guest),
				updating: getUpdates().active(guest)?.type ?? null
			});
		})
		.sort((a, b) => a.title.localeCompare(b.title, locale()));
	const backupDays = getBackupDays(db);
	const infos = Object.fromEntries(
		overview.guests.map((guest) => [
			guest.vmid,
			getBackups().info(guest, online.has(guest.node), backupDays, settings.get(guest.vmid)?.noBackup ?? false)
		])
	);
	const failedJobs = getBackups().failedJobs(onlineNames);
	const items = byUrgency([
		...assess(overview, services, poolLimit),
		...getUpdates().attention(services),
		...scheduleAttention(getSchedules().unseen()),
		// An offline host is reported already, and its services cannot be backed up now anyway.
		...backupAttention(services.filter((service) => online.has(service.node)), infos, failedJobs)
	]);
	return {
		headline: headline(items, services.length),
		items,
		services,
		overview,
		poolLimit,
		tasks: tasks.filter((task) => !isConsole(task.type)),
		backups: infos,
		backupDays,
		failedJobs,
		unreadableHosts: getBackups().unreadable(onlineNames),
		scheduled: scheduledResult(),
		oldHelpers: onlineNames.filter((name) => getUpdates().helperState(name).state === 'outdated'),
		ownSystem: ownVmid === null ? null : getOwnSystem().view()
	};
}

function scheduledResult(): HomeData['scheduled'] {
	const run = getBulk().latest();
	return run?.schedule && run.endedAt !== null ? { at: run.startedAt, text: resultText(run.items), kind: run.kind } : null;
}

/** The backups of the last days. One day more than is shown, because the day starts at another time in the browser. */
export function loadRecentBackups(services: Service[]): { tries: Record<number, Attempt[]>; failedJobs: FailedJob[] } {
	const since = Math.floor(Date.now() / 1000) - (BACKUP_DAYS + 1) * 86_400;
	return {
		tries: Object.fromEntries(services.map(({ vmid }) => [vmid, getBackups().recent(vmid, since)])),
		failedJobs: getBackups().recentFailedJobs(since)
	};
}

export const loadTaskResults = (tasks: Task[]) => getBackups().results(tasks);

export interface Forecasts {
	/** By "node/vg/name" */
	pools: Record<string, Forecast>;
	/** By "node/name", with * for shared storage */
	storages: Record<string, Forecast>;
}

let readHistory: ProxmoxSource['storageHistory'] | undefined;

export async function loadForecasts({ nodes, pools, storages }: Overview): Promise<Forecasts> {
	const proxmox = getSource();
	// The demo changes its past with the case, so it is not remembered there.
	readHistory ??= demo ? proxmox.storageHistory : cached(30 * 60_000, proxmox.storageHistory);
	const look = async (node: string | null | undefined, storage: string | undefined, used: number | null, size: number | null) => {
		if (!node || !storage) return { kind: 'unknown' } as const;
		return forecast(await readHistory!(node, storage).catch(() => []), used, size);
	};
	const names = await proxmox.poolStorages().catch(() => []);
	const online = new Set(nodes.filter((node) => node.online).map((node) => node.name));
	const [poolEntries, storageEntries] = await Promise.all([
		Promise.all(
			pools.map(async (pool) => {
				const name = names.find(
					(entry) => entry.vg === pool.vg && entry.pool === pool.name && (entry.nodes?.includes(pool.node) ?? true)
				);
				return [`${pool.node}/${pool.vg}/${pool.name}`, await look(pool.node, name?.storage, pool.used, pool.size)] as const;
			})
		),
		Promise.all(
			storages
				.filter((storage) => storage.type !== 'lvmthin' && storage.via !== null && online.has(storage.via))
				.map(async (storage) =>
					[`${storage.node ?? '*'}/${storage.name}`, await look(storage.via, storage.name, storage.used, storage.size)] as const
				)
		)
	]);
	return { pools: Object.fromEntries(poolEntries), storages: Object.fromEntries(storageEntries) };
}

export const listOperations = (): Operation[] => getPower().list();
export const dismissOperation = (id: string) => getPower().dismiss(id);

/** Checks the current state in Proxmox, then starts the action. Throws Refused or ProxmoxError. */
export async function runPower(vmid: number, action: PowerAction): Promise<Operation> {
	forget();
	const overview = await currentOverview();
	const guest = overview.guests.find((entry) => entry.vmid === vmid);
	if (!guest) throw new Refused(t().services.refused.noService);
	await getUpdates().sync([guest.node]);
	if (getUpdates().active(guest)) throw new Refused(t().services.refused.updating);
	const nodeOnline = overview.nodes.some((node) => node.name === guest.node && node.online);
	return getPower().run(guest, action, nodeOnline);
}

export function loadTaskLog(upid: string): Promise<Result<string[] | null>> {
	return attempt(async () => {
		// Only tasks from the list, so the browser cannot make up paths.
		const task = (await getSource().tasks()).find((entry) => entry.upid === upid);
		if (!task) return null;
		// Proxmox counts from the start, but of a running task the newest lines matter.
		if (task.state === 'running') return (await getSource().taskLog(task.node, task.upid, true)).slice(-500);
		return getSource().taskLog(task.node, task.upid);
	});
}

export interface ServiceDetails {
	config: Result<GuestConfig>;
	snapshots: Result<Snapshot[]>;
	interfaces: Result<GuestInterface[]>;
	history: Result<HistoryPoint[]>;
	inBackupJob: Result<boolean>;
}

/** Each part may fail on its own, so one error does not hide the rest of the page. */
export async function loadDetails(service: Service, range: HistoryRange): Promise<ServiceDetails> {
	const proxmox = getSource();
	const [config, snapshots, interfaces, history, inBackupJob] = await Promise.all([
		attempt(() => proxmox.config(service)),
		attempt(() => proxmox.snapshots(service)),
		attempt(async () => (service.status === 'running' ? proxmox.interfaces(service) : [])),
		attempt(() => proxmox.history(service, range)),
		attempt(async () => !(await proxmox.withoutBackupJob()).has(service.vmid))
	]);
	return { config, snapshots, interfaces, history, inBackupJob };
}

async function storageFor(guest: Pick<Service, 'vmid' | 'node'>, storages: Overview['storages']): Promise<string | null> {
	// Without the list of jobs there is still a storage to use.
	return backupStorage(guest, storages, await getSource().backupJobs().catch(() => []));
}

const unknownConfig: Pick<GuestConfig, 'bindMounts' | 'unsavedDisks' | 'noSnapshot'> = { bindMounts: [], unsavedDisks: [], noSnapshot: null };

export interface UpdateView {
	/** Set when the helper on this host cannot be used */
	problem: Problem | null;
	/** Newest first */
	jobs: Job[];
	/** Default of this service, or the next best if that is not possible */
	choice: BackupChoice;
	/** Folders of the host, which are not part of a backup */
	bindMounts: string[];
	unsavedDisks: string[];
	noSnapshot: NoSnapshot | null;
	/** Where a backup goes. null: Proxmox has no storage for it. */
	storage: string | null;
	checkUrl: string | null;
	/** Update whose snapshot can be restored */
	rollback: { job: string; snapshot: string } | null;
	/** Waiting version that schedules leave out, because it had to be undone */
	skipped: string | null;
	/** The problem of the newest job is no longer reported, because the user wanted that */
	muted: boolean;
}

/** null if the app cannot update this service at all. */
export async function describeUpdate(service: Service, details: ServiceDetails, storages: Overview['storages']): Promise<UpdateView | null> {
	if (!service.update && !service.os) return null;
	const db = getDb();
	const jobs = getUpdates().jobsOf(service).filter((job) => job.type !== 'cleanup').slice(0, 10);
	const { bindMounts, unsavedDisks, noSnapshot } = details.config.ok ? details.config.value : unknownConfig;
	const storage = await storageFor(service, storages);
	const saved = getBackupChoice(db, service.vmid);
	const last = lastUpdate(jobs);
	const exists = details.snapshots.ok && details.snapshots.value.some((s) => s.name === last?.snapshot);
	return {
		problem: getUpdates().problem(service.node),
		jobs,
		choice: saved === 'snapshot' && noSnapshot ? 'backup' : saved,
		bindMounts,
		unsavedDisks,
		noSnapshot,
		storage,
		checkUrl: checkAddress(service),
		rollback: last?.snapshot && exists && !last.rolledBack ? { job: last.id, snapshot: last.snapshot } : null,
		skipped: isSkipped(service) ? getSkippedVersion(db, service.vmid) : null,
		muted: jobs[0] !== undefined && getUpdates().isSeen(jobs[0].id)
	};
}

const isSkipped = ({ vmid, update }: Pick<Service, 'vmid' | 'update'>): boolean =>
	update?.state === 'available' && getSkippedVersion(getDb(), vmid) === update.latest;

/** Services without an address that tells whether they work. Their updates are never undone automatically. */
export const withoutCheck = (services: Service[]): number[] =>
	services.filter((service) => checkAddress(service) === null).map((service) => service.vmid);

/** The address that tells whether a service works: its own setting, or else the link. */
const checkAddress = (service: Pick<Service, 'vmid' | 'link'>): string | null =>
	internalAddress(getAllServiceSettings(getDb()).get(service.vmid)?.checkUrl ?? service.link);

async function findService(vmid: number): Promise<{ service: Service; overview: Overview }> {
	forget();
	const home = await loadHome();
	if (!home.ok) throw new Refused(t().services.refused.nothingHappened(home.problem.title));
	const service = home.value.services.find((entry) => entry.vmid === vmid);
	if (!service) throw new Refused(t().services.refused.noService);
	if (service.busy) throw new Refused(t().updates.refused.otherAction);
	return { service, overview: home.value.overview };
}

/** Throws Refused with a message for the user. */
export const startUpdate = (vmid: number, kind: UpdateKind, choice: BackupChoice, remember: boolean): Promise<void> =>
	getPower().reserve(vmid, () => orderUpdate(vmid, kind, choice, remember));

async function orderUpdate(vmid: number, kind: UpdateKind, choice: BackupChoice, remember: boolean): Promise<void> {
	const { service, overview } = await findService(vmid);
	const config = await attempt(() => getSource().config(service));
	if (!config.ok) throw new Refused(t().services.refused.nothingHappened(config.problem.title));
	await getUpdates().start(service, {
		kind,
		choice,
		remember,
		noSnapshot: config.value.noSnapshot,
		storage: await storageFor(service, overview.storages),
		checkUrl: checkAddress(service)
	});
	forget();
}

/** The current state of a container in the queue, read again right before its turn. */
async function bulkTarget(vmid: number): Promise<BulkTarget> {
	forget();
	const overview = await currentOverview();
	const guest = overview.guests.find((entry) => entry.vmid === vmid);
	if (!guest) throw new Refused(keep((texts) => texts.updates.refused.serviceGone));
	if (!overview.nodes.some((node) => node.name === guest.node && node.online)) {
		throw new Refused(keep((texts) => texts.updates.refused.hostOffline(guest.node)));
	}
	const config = await getSource().config(guest);
	return {
		guest,
		busy: getPower().active(vmid) !== null,
		options: {
			noSnapshot: config.noSnapshot,
			storage: await storageFor(guest, overview.storages),
			checkUrl: checkAddress({ vmid, link: getAllServiceSettings(getDb()).get(vmid)?.link ?? null })
		}
	};
}

/** Checks all chosen containers and puts them into the queue. Throws Refused, then nothing has started. */
export async function startBulk({ kind, picks, onError }: BulkRequest): Promise<void> {
	const home = await loadHome();
	if (!home.ok) throw new Refused(t().services.refused.nothingHappened(home.problem.title));
	const chosen = await Promise.all(
		picks.map(async ({ vmid, choice }) => {
			const service = home.value.services.find((entry) => entry.vmid === vmid);
			if (!service) throw new Refused(t().updates.refused.unknownService);
			const problem = getUpdates().problem(service.node);
			if (problem) throw new Refused(`${service.title}: ${problem.title}. ${problem.hint}`);
			const config = await attempt(() => getSource().config(service));
			if (!config.ok) throw new Refused(`${service.title}: ${config.problem.title}.`);
			try {
				getUpdates().prepare(service, {
					kind,
					choice,
					noSnapshot: config.value.noSnapshot,
					storage: await storageFor(service, home.value.overview.storages),
					checkUrl: null
				});
			} catch (error) {
				throw error instanceof Refused ? new Refused(`${service.title}: ${error.message}`) : error;
			}
			return { vmid, title: service.title, choice };
		})
	);
	getBulk().start(chosen, onError, null, kind);
	schedule(0);
}
export const cancelBulk = () => getBulk().cancel();
export const dismissBulk = () => getBulk().dismiss();
export const isBulkActive = (): boolean => getBulk().isActive();

export interface BulkChoice {
	/** The saved default, or the next best if that is not possible */
	standard: BackupChoice;
	bindMounts: string[];
	unsavedDisks: string[];
	noSnapshot: NoSnapshot | null;
	storage: string | null;
	/** Why this container cannot be chosen */
	blocked: string | null;
}

export interface BulkView {
	run: BulkRun | null;
	choices: Record<number, BulkChoice>;
}

const isUnderBackup = (tasks: Task[], picks: Service[]) =>
	tasks.some(
		(task) =>
			task.type === 'vzdump' &&
			task.state === 'running' &&
			// A job for several guests may get to any of them next.
			picks.some((service) => service.node === task.node && (task.vmid === null || task.vmid === service.vmid))
	);

/** Starts the updates of a schedule, if there are any and nothing is in the way. */
async function launchSchedule(schedule: Pick<Schedule, 'id' | 'kind' | 'vmids' | 'backup' | 'onError' | 'autoRollback'>): Promise<LaunchResult> {
	const wait = (reason: Kept): LaunchResult => ({ kind: 'wait', reason });
	const waitFor = ({ title }: KeptProblem) => wait(keep((texts) => texts.schedules.reasons.problem(inner(title))));
	if (getBulk().isActive()) return wait(keep((texts) => texts.schedules.reasons.otherUpdates));
	forget();
	const overview = await tryTo(currentOverview);
	if (!overview.ok) return waitFor(overview.problem);
	// Nobody has looked at the app for hours, so what it knows about versions is old.
	const onlineNames = overview.value.nodes.filter((node) => node.online).map((node) => node.name);
	const isOs = schedule.kind === 'os';
	await (isOs ? getUpdates().refreshSystems(onlineNames) : getUpdates().refreshInfo(onlineNames));
	const infoOf = (service: Service) => (isOs ? service.os : service.update);
	const home = await tryTo(readHome);
	if (!home.ok) return waitFor(home.problem);
	const { services, overview: current } = home.value;

	const wanted = services.filter((service) => infoOf(service) && (schedule.vmids?.includes(service.vmid) ?? true));
	const online = new Set(current.nodes.filter((node) => node.online).map((node) => node.name));
	const silent = [...new Set(wanted.map((service) => service.node))].filter((node) => !online.has(node) || getUpdates().problem(node) || (isOs && getUpdates().systemsFailed(node)));
	const skipped = isOs ? [] : wanted.filter(isSkipped);
	const picks = wanted.filter(
		(service) => !skipped.includes(service) && infoOf(service)?.state === 'available' && !silent.includes(service.node) && !service.busy && !service.updating
	);
	if (picks.length === 0) {
		if (silent.length > 0) return wait(keep((texts) => texts.schedules.reasons.noHelper(silent.join(', '))));
		const unknown = wanted.filter((service) => infoOf(service)?.state !== 'current' && !byHandOf(infoOf(service)) && !skipped.includes(service)).length;
		const titles = skipped.map((service) => service.title);
		return { kind: 'nothing', text: keep((texts) => texts.schedules.nothing(titles, unknown)) };
	}
	const tasks = await tryTo(() => getSource().tasks());
	if (!tasks.ok) return waitFor(tasks.problem);
	if (isUnderBackup(tasks.value, picks)) return wait(keep((texts) => texts.schedules.reasons.backup));

	const db = getDb();
	const chosen = await Promise.all(
		picks.map(async (service) => {
			// If this fails, the check before each update finds out.
			const config = await attempt(() => getSource().config(service));
			return {
				vmid: service.vmid,
				title: service.title,
				choice: scheduledChoice(schedule.backup, getBackupChoice(db, service.vmid), config.ok && config.value.noSnapshot !== null),
				target: !isOs && service.update?.state === 'available' ? service.update.latest : null
			};
		})
	);
	try {
		getBulk().start(chosen, schedule.onError, schedule.id, schedule.kind, schedule.autoRollback);
	} catch (error) {
		if (error instanceof Refused) return wait(error.kept);
		throw error;
	}
	return { kind: 'started', text: keep((texts) => texts.schedules.started) };
}

export const listSchedules = (): Schedule[] => getSchedules().list();
/** What happened on the part of the axis that the page shows, by schedule */
export const listScheduleRuns = (): Record<string, ScheduleRun[]> => {
	const now = Math.floor(Date.now() / 1000);
	return Object.fromEntries(getSchedules().list().map(({ id, repeat }) => [id, getSchedules().runs(id, now - axisOf[repeat].past)]));
};
export const removeSchedule = (id: string) => getSchedules().remove(id);
export const toggleSchedule = (id: string, enabled: boolean) => getSchedules().toggle(id, enabled);
export const markSchedulesSeen = () => getSchedules().markSeen();

/** Throws Refused. */
export async function saveSchedule(id: string | null, spec: ScheduleSpec): Promise<void> {
	if (spec.vmids) {
		const home = await loadHome();
		if (!home.ok) throw new Refused(t().services.refused.notSaved(home.problem.title));
		const possible = new Set(home.value.services.filter((service) => (spec.kind === 'os' ? service.os : service.update)).map((service) => service.vmid));
		if (!spec.vmids.every((vmid) => possible.has(vmid))) throw new Refused(t().schedules.refused.cannotUpdate);
	}
	getSchedules().save(id, spec);
}

/** Starts it right away, without changing when it is due. Throws Refused. */
export async function runScheduleNow(id: string): Promise<void> {
	const found = getSchedules().list().find((entry) => entry.id === id);
	if (!found) throw new Refused(t().schedules.refused.gone);
	const result = await launchSchedule(found);
	if (result.kind === 'wait') throw new Refused(t().schedules.refused.notNow(show(result.reason)));
	getSchedules().record(id, result.kind, result.text);
	schedule(0);
}

export async function loadBulk({ services, overview }: HomeData): Promise<BulkView> {
	const db = getDb();
	const updatable = services.filter((service) => service.update || service.os);
	const choices = await Promise.all(
		updatable.map(async (service): Promise<[number, BulkChoice]> => {
			// If this fails, the check before the start catches it.
			const { bindMounts, unsavedDisks, noSnapshot } = await getSource().config(service).catch(() => unknownConfig);
			const saved = getBackupChoice(db, service.vmid);
			const problem = getUpdates().problem(service.node);
			return [
				service.vmid,
				{
					standard: saved === 'snapshot' && noSnapshot ? 'backup' : saved,
					bindMounts,
					unsavedDisks,
					noSnapshot,
					storage: await storageFor(service, overview.storages),
					blocked: problem ? `${problem.title}.` : service.status !== 'running' ? t().updates.onlyRunning : null
				}
			];
		})
	);
	return { run: getBulk().latest(), choices: Object.fromEntries(choices) };
}

/** The snapshots of updates that the app will delete by itself after `days` */
export function loadUpdateSnapshots(services: Service[]): { list: UpdateSnapshot[]; days: number } {
	const days = getSnapshotDays(getDb());
	const list = services.flatMap((service) => {
		const jobs = getUpdates().jobsOf(service);
		return withSnapshot(jobs).map((job) => ({
			vmid: service.vmid,
			title: service.title,
			kind: job.kind,
			deleteAt: job.startedAt + days * 86_400,
			problem: jobs.find((entry) => entry.type === 'cleanup' && entry.target === job.id)?.problem ?? null
		}));
	});
	return { list, days };
}

const BUSY_MS = 1_000;
const IDLE_MS = 2_000;
const TIDY_EVERY_MS = 10 * 60_000;
let timer: NodeJS.Timeout | undefined;
let working = false;
let tidyAt = 0;

function schedule(ms: number) {
	clearTimeout(timer);
	timer = setTimeout(() => inBackground(work), ms);
	timer.unref();
}

/** The queue goes first. Old snapshots are only deleted while no run is active. */
async function work() {
	if (working) return;
	working = true;
	let next = IDLE_MS;
	try {
		const busy = await getBulk().step();
		// Also during a run, so that a schedule that is due knows why it has to wait.
		await getSchedules().tick();
		if (busy || getBulk().isActive()) {
			next = BUSY_MS;
			tidyAt = 0;
		} else if (Date.now() >= tidyAt) {
			tidyAt = Date.now() + TIDY_EVERY_MS;
			if (await tidy()) tidyAt = Date.now() + 15_000;
		}
	} catch (error) {
		console.error(error);
		next = 5_000;
	} finally {
		working = false;
		schedule(next);
	}
}

/** After the setting has changed, nobody should have to wait for the next round. */
export function tidySoon() {
	tidyAt = 0;
}

async function tidy(): Promise<boolean> {
	const overview = await attempt(() => getSource().overview());
	if (!overview.ok) return false;
	const online = new Set(overview.value.nodes.filter((node) => node.online).map((node) => node.name));
	const guests = overview.value.guests.filter(
		(guest) => guest.type === 'lxc' && online.has(guest.node) && !getPower().active(guest.vmid)
	);
	return tidyUp(
		{ updates: getUpdates(), snapshots: (guest) => getSource().snapshots(guest), ownVmid: getConfig().ownVmid },
		guests,
		getSnapshotDays(getDb())
	);
}

const WATCH_MS = 60_000;
const WATCH_DEMO_MS = 2_000;
let watchTimer: NodeJS.Timeout | undefined;
let watching = false;

function watchSoon(ms = 0) {
	clearTimeout(watchTimer);
	watchTimer = setTimeout(() => inPushLanguage(watch), ms);
	watchTimer.unref();
}

/** Has its own rhythm, because a slow ntfy server must not hold up the updates. */
async function watch() {
	if (watching) return;
	watching = true;
	try {
		// Without messages, nobody asks Proxmox in the background.
		if (usesNtfy(getNotifySettings(getDb())) || usesPhones()) {
			const home = await loadHome();
			const wantsExploited = getNotifySettings(getDb()).kinds.includes('exploited');
			const look = (value: HomeData) => lookAtHome({ ...value, security: wantsExploited ? loadAllSecurity(value) : null }, getBulk().latest(), loadSelfUpdate());
			await getNotifier().check(home.ok ? look(home.value) : lookAtProblem(home.problem));
		}
	} catch (error) {
		console.error(error);
	} finally {
		watching = false;
		watchSoon(getConfig().demo ? WATCH_DEMO_MS : WATCH_MS);
	}
}

export interface NotifyView {
	settings: NotifySettings;
	log: NotifyLogEntry[];
	/** false in the demo */
	sends: boolean;
	phones: Phone[];
	/** Names the key from Apple. null if there is none. */
	keyId: string | null;
	/** Whether messages to the app can go through the relay, so that nobody needs a key */
	relay: boolean;
	/** Whether a phone with the app can get messages */
	possible: boolean;
	/** Whether anybody gets messages right now */
	active: boolean;
}
export const loadNotify = (): NotifyView => ({
	settings: getNotifySettings(getDb()),
	log: getNotifier().log().map((entry) => ({ ...entry, error: entry.error && show(unpack(entry.error)), partly: entry.partly ? show(unpack(entry.partly)) : null })),
	sends: getConfig().sendsMessages,
	phones: listPhones(getDb()),
	keyId: getAppleKey(getDb())?.keyId ?? null,
	relay: getConfig().relay !== null,
	possible: canReachPhones(),
	active: usesNtfy(getNotifySettings(getDb())) || usesPhones()
});

export function switchNotify(enabled: boolean) {
	// What is wrong right now is reported again after switching it back on.
	if (enabled) switchOn(getDb());
	else {
		changeNotifySettings(getDb(), { enabled });
		// The phones with the app have already been told.
		if (!usesPhones()) getNotifier().forget();
	}
	watchSoon();
}
/** Throws Refused. `expert`: whether the expert view is on for whoever saves this. */
export function saveNotify(change: Partial<NotifySettings>, expert: boolean) {
	const db = getDb();
	const { kinds } = getNotifySettings(db);
	if (!expert && change.kinds?.some((kind) => needsExpert(kind) && !kinds.includes(kind))) throw new Refused(keep((x) => x.notify.refused.expert));
	// Nobody may be listening on another server yet.
	const moved = change.server !== undefined && change.server !== getNotifySettings(db).server;
	changeNotifySettings(db, { ...change, ...(moved ? { tested: false } : {}) });
	getNotifier().retryNow();
	watchSoon();
}
/** Whoever switches off the expert view does not want anything to be looked up any more. */
export function stopExpertMessages() {
	const db = getDb();
	const { kinds } = getNotifySettings(db);
	if (kinds.some(needsExpert)) changeNotifySettings(db, { kinds: kinds.filter((kind) => !needsExpert(kind)) });
}
export function renewTopic() {
	changeNotifySettings(getDb(), { topic: newTopic(), tested: false });
}
/** Returns the problem, or null if it was sent. */
export async function testNotify(): Promise<string | null> {
	// The message is in the same language as the ones that follow it.
	const error = await inPushLanguage(() => getNotifier().test({ via: viaNtfy }));
	if (error === null) watchSoon();
	return error && show(error);
}

/** Throws Refused. */
export function switchPhone(session: string, phone: NewPhone | null) {
	const db = getDb();
	if (!phone) removePhoneOf(db, session);
	else {
		if (!canReachPhones()) throw new Refused(keep((x) => x.notify.phone.failed.noKey));
		startLanguage(db);
		// What is wrong right now is news for the first one.
		if (!usesPhones() && !usesNtfy(getNotifySettings(db))) getNotifier().forget();
		addPhone(db, { ...phone, session });
	}
	watchSoon();
}
export const isPhoneOn = (session: string) => hasPhoneOf(getDb(), session);
export const forgetPhone = (id: number) => removePhone(getDb(), id);
export function saveAppleKey(key: AppleKey | null) {
	setAppleKey(getDb(), key);
	getNotifier().retryNow();
	watchSoon();
}
/** Throws Refused if no phone got it. */
export async function testPhones(): Promise<void> {
	if (!usesPhones()) throw new Refused(keep((x) => x.notify.phone.failed.nobody));
	const error = await inPushLanguage(() => getNotifier().test({ via: viaApple, confirms: false }));
	if (error) throw new Refused(error);
}

let selfUpdate: SelfUpdate | null | undefined;
/** null while developing, because then there is no release to compare with. */
function getSelfUpdate(): SelfUpdate | null {
	if (selfUpdate === undefined) {
		const { demo: isDemo, release, databasePath, helper } = getConfig();
		selfUpdate = !release
			? null
			: isDemo
				? createDemoSelfUpdate(release.version)
				: createSelfUpdate({
						db: getDb(),
						version: release.version,
						helperBuild: helper ? release.helperBuild : null,
						repo: readRepo(),
						requestFile: join(dirname(databasePath), 'update-request'),
						betaFile: join(dirname(databasePath), 'beta-channel'),
						statusFile: '/run/proxmoxmanager-update/status.json',
						unitFile: '/etc/systemd/system/proxmoxmanager-update.path'
					});
	}
	return selfUpdate;
}
export const loadSelfUpdate = (): SelfUpdateView | null => getSelfUpdate()?.view() ?? null;
export const postponeSelfUpdate = () => getSelfUpdate()?.postpone();
/** Throws Refused. */
export async function checkSelfUpdate(): Promise<void> {
	const problem = await getSelfUpdate()?.check(true);
	if (problem) throw new Refused(problem);
}
/** Also looks for betas right away. Throws Refused if that does not work, but the choice is kept. */
export async function setSelfUpdateBeta(on: boolean): Promise<void> {
	getSelfUpdate()?.setBeta(on);
	if (on) await checkSelfUpdate();
}
/** Throws Refused. */
export async function startSelfUpdate(): Promise<void> {
	const own = getSelfUpdate();
	if (!own) throw new Refused(keep((x) => x.version.refused.noRelease));
	const home = await loadHome();
	if (isBulkActive() || (home.ok && home.value.services.some((service) => service.updating))) {
		throw new Refused(keep((x) => x.version.refused.busy));
	}
	own.start();
}

const SELF_CHECK_MS = 10 * 60_000;
/** Looks often, but GitHub is only asked once a day. */
function checkSelfSoon(ms: number) {
	setTimeout(() => {
		void getSelfUpdate()?.check();
		checkSelfSoon(SELF_CHECK_MS);
	}, ms).unref();
}

/** Called once when the app starts. A run that was interrupted by a restart goes on. */
export const startBackground = () => {
	schedule(1_000);
	watchSoon(5_000);
	checkSelfSoon(10_000);
};

export const startRollback = (vmid: number, jobId: string): Promise<void> =>
	getPower().reserve(vmid, async () => {
		const { service } = await findService(vmid);
		await getUpdates().rollback(service, jobId, checkAddress(service));
		forget();
	});

export async function markJobSeen(vmid: number, jobId: string): Promise<void> {
	const { service } = await findService(vmid);
	getUpdates().markSeen(service, jobId);
}

/** Part of a log, null if there is no such job. Throws HelperError. */
export async function readJobLog(vmid: number, jobId: string, from: number): Promise<LogChunk | null> {
	const guest = (await getSource().overview()).guests.find((entry) => entry.vmid === vmid);
	const chunk = guest ? await getUpdates().log(guest, jobId, from) : null;
	return chunk && { ...chunk, text: translateLog(chunk.text) };
}

/** What a container has logged itself. The app does not keep it. */
export async function readContainerLog(vmid: number): Promise<Result<string>> {
	const overview = await attempt(() => getSource().overview());
	if (!overview.ok) return overview;
	const guest = overview.value.guests.find((entry) => entry.vmid === vmid);
	try {
		if (guest?.type !== 'lxc') throw new HelperError('refused', `No container ${vmid}`, 'not_here');
		if (vmid === getConfig().ownVmid) throw new HelperError('refused', `VMID ${vmid}`, 'own_container');
		return { ok: true, value: await getUpdates().containerLog(guest) };
	} catch (error) {
		return { ok: false, problem: explainHelperError(error) };
	}
}

let readNetwork:
	| {
			config: (vmid: number, node: string, type: Guest['type']) => Promise<GuestConfig>;
			interfaces: (vmid: number, node: string, type: Guest['type']) => Promise<GuestInterface[]>;
			host: (node: string) => Promise<NodeInterface[]>;
	  }
	| undefined;

/** All services sorted by network. What cannot be read is named instead of left out. */
export async function loadNetwork({ services, overview }: HomeData): Promise<NetworkPlan> {
	const proxmox = getSource();
	// The page refreshes often and needs two requests per service. The demo is not remembered, it changes with the case.
	const keep = <Args extends (string | number)[], T>(load: (...args: Args) => Promise<T>) => (demo ? load : cached(60_000, load));
	readNetwork ??= {
		config: keep((vmid: number, node: string, type: Guest['type']) => proxmox.config({ vmid, node, type })),
		interfaces: keep((vmid: number, node: string, type: Guest['type']) => proxmox.interfaces({ vmid, node, type })),
		host: keep(proxmox.nodeNetwork)
	};
	const { config, interfaces, host } = readNetwork;
	const online = overview.nodes.filter((node) => node.online).map((node) => node.name);
	const [guests, hosts] = await Promise.all([
		Promise.all(
			services.map(async (service): Promise<ServiceNetwork> => {
				const { vmid, node, type } = service;
				if (!online.includes(node)) return { service, nets: null, live: null };
				const [setup, live] = await Promise.all([
					config(vmid, node, type).catch(() => null),
					service.status === 'running' ? interfaces(vmid, node, type).catch(() => null) : []
				]);
				return { service, nets: setup?.nets ?? null, live };
			})
		),
		Promise.all(online.map(async (name) => ({ name, interfaces: await host(name).catch(() => []) })))
	]);
	return planNetwork(guests, hosts);
}

export interface HostView {
	details: Result<NodeDetails>;
	network: Result<NodeInterface[]>;
	history: Result<HistoryPoint[]>;
	helperProblem: Problem | null;
}

export async function loadHost(name: string, range: HistoryRange): Promise<HostView> {
	const proxmox = getSource();
	const [details, network, history] = await Promise.all([
		attempt(() => proxmox.node(name)),
		attempt(() => proxmox.nodeNetwork(name)),
		attempt(() => proxmox.nodeHistory(name, range))
	]);
	return { details, network, history, helperProblem: getUpdates().problem(name) };
}

/** The address of this container, as the hosts see it. With several, the one next to the hosts. */
function ownAddress(hostIps: string[]): string | null {
	if (demo) return '192.168.1.100';
	const own = Object.values(networkInterfaces())
		.flatMap((entries) => entries ?? [])
		.filter((entry) => entry.family === 'IPv4' && !entry.internal);
	const near = own.find(({ cidr }) => cidr && hostIps.some((ip) => subnetOf(`${ip}/${cidr.split('/')[1]}`) === subnetOf(cidr)));
	return (near ?? own[0])?.address ?? null;
}

let readHostAddress: ((node: string) => Promise<string | null>) | undefined;

/** The helpers of all hosts, with everything their commands need. The tokens are not part of it. */
/** What the API key of the app may do. null if Proxmox does not tell. */
export const loadPrivileges = (): Promise<string[] | null> =>
	getSource()
		.privileges()
		.catch(() => null);

export async function loadHelpers(): Promise<Result<HelpersView>> {
	const home = await loadHome();
	if (!home.ok) return home;
	const proxmox = getSource();
	readHostAddress ??= cached(60_000, async (node: string) => hostAddress(await proxmox.nodeNetwork(node)));
	const { ownVmid, release } = getConfig();
	const hosts = await Promise.all(
		home.value.overview.nodes.map(async ({ name, online }) => {
			const known = getUpdates().helperAddress(name);
			// HELPERS may name the host by its domain, but the installer needs an address.
			const ip = known && isIpv4(known) ? known : online ? await readHostAddress!(name).catch(() => null) : null;
			const helper = getUpdates().helperState(name);
			return { name, ip, configured: helper.state !== 'missing', sharesToken: getUpdates().helperSharesToken(name), ...(online ? helper : { state: 'offline' as const, problem: null }) };
		})
	);
	hosts.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
	return {
		ok: true,
		value: { hosts, appIp: ownAddress(hosts.flatMap(({ ip }) => ip ?? [])), ownVmid, release: release && { version: release.version, key: release.key } }
	};
}
