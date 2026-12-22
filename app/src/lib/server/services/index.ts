import type {
	AttentionItem,
	BackupChoice,
	GuestConfig,
	GuestInterface,
	HistoryPoint,
	HistoryRange,
	Job,
	NodeDetails,
	NodeInterface,
	Operation,
	Overview,
	PowerAction,
	Problem,
	Result,
	Service,
	Snapshot,
	Task
} from '../../types.ts';
import { cached } from '../cache.ts';
import { getConfig } from '../config.ts';
import { getDb } from '../db/index.ts';
import { getAllServiceSettings, getBackupChoice, getBackupStorage, getPoolLimit } from '../db/settings.ts';
import { createDemoSource, type DemoScenario } from '../proxmox/demo.ts';
import { createDemoHelper, demoReleases } from '../helper/demo.ts';
import { createRealHelper } from '../helper/real.ts';
import { HelperError, type HelperSource, type LogChunk } from '../helper/source.ts';
import { createRealSource } from '../proxmox/real.ts';
import { toProblem, type ProxmoxSource } from '../proxmox/source.ts';
import { isConsole, powerActionOf } from '../../tasks.ts';
import { assess, byUrgency, headline, toService } from './health.ts';
import { internalAddress } from './input.ts';
import { explainHelperError } from './job-text.ts';
import { createPower, Refused, type Power } from './power.ts';
import { createDemoReleases, createReleases } from './releases.ts';
import { backupStorages, chooseStorage, createUpdates, type Updates } from './updates.ts';

let demoScenario: DemoScenario = 'problems';
export const getDemoScenario = () => demoScenario;
export function setDemoScenario(scenario: DemoScenario) {
	demoScenario = scenario;
	getPower().clear();
	getUpdates().clear();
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
				withoutBackupJob: cached(60_000, real.withoutBackupJob)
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
	const missing = () => Promise.reject(new HelperError('missing', 'HELPERS ist leer'));
	return { has: () => false, containers: missing, containerLog: missing, jobs: missing, log: missing, start: missing };
})();

let updates: Updates | undefined;
function getUpdates(): Updates {
	if (!updates) {
		const { helper, ownVmid } = getConfig();
		const db = getDb();
		getSource();
		if (demo) demoHelper = createDemoHelper(demo, getDemoScenario);
		updates = createUpdates({
			helper: demoHelper ?? (helper ? createRealHelper(helper) : noHelper),
			releases: demo ? createDemoReleases(demoReleases) : createReleases(db),
			db,
			ownVmid,
			...(demo ? { jobsTtl: 0 } : {})
		});
	}
	return updates;
}

async function attempt<T>(load: () => Promise<T>): Promise<Result<T>> {
	try {
		return { ok: true, value: await load() };
	} catch (error) {
		return { ok: false, problem: toProblem(error) };
	}
}

export interface HomeData {
	headline: string;
	items: AttentionItem[];
	services: Service[];
	overview: Overview;
	poolLimit: number;
	tasks: Task[];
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

export function loadHome(): Promise<Result<HomeData>> {
	return attempt(async () => {
		const [overview, tasks] = await Promise.all([
			currentOverview(),
			// The page is still useful without the list of tasks.
			getSource()
				.tasks()
				.catch(() => [] as Task[])
		]);
		await getUpdates().sync(overview.nodes.filter((node) => node.online).map((node) => node.name));
		const db = getDb();
		const settings = getAllServiceSettings(db);
		const poolLimit = getPoolLimit(db);
		const { ownVmid } = getConfig();
		const online = new Set(overview.nodes.filter((node) => node.online).map((node) => node.name));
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
					updating: getUpdates().active(guest)?.type ?? null
				});
			})
			.sort((a, b) => a.title.localeCompare(b.title, 'de'));
		const items = byUrgency([...assess(overview, services, poolLimit), ...getUpdates().attention(services)]);
		return {
			headline: headline(items, services.length),
			items,
			services,
			overview,
			poolLimit,
			tasks: tasks.filter((task) => !isConsole(task.type))
		};
	});
}

export const listOperations = (): Operation[] => getPower().list();
export const dismissOperation = (id: string) => getPower().dismiss(id);

/** Checks the current state in Proxmox, then starts the action. Throws Refused or ProxmoxError. */
export async function runPower(vmid: number, action: PowerAction): Promise<Operation> {
	forget();
	const overview = await currentOverview();
	const guest = overview.guests.find((entry) => entry.vmid === vmid);
	if (!guest) throw new Refused('Diesen Dienst gibt es nicht.');
	await getUpdates().sync([guest.node]);
	if (getUpdates().active(guest)) throw new Refused('Der Dienst wird gerade aktualisiert. Warte, bis das fertig ist.');
	const nodeOnline = overview.nodes.some((node) => node.name === guest.node && node.online);
	return getPower().run(guest, action, nodeOnline);
}

export function loadTaskLog(upid: string): Promise<Result<string[] | null>> {
	return attempt(async () => {
		// Only tasks from the list, so the browser cannot make up paths.
		const task = (await getSource().tasks()).find((entry) => entry.upid === upid);
		return task ? getSource().taskLog(task.node, task.upid) : null;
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

export interface UpdateView {
	/** Set when the helper on this host cannot be used */
	problem: Problem | null;
	/** Newest first */
	jobs: Job[];
	/** Default of this service, or the next best if that is not possible */
	choice: BackupChoice;
	/** Folders of the host that make a snapshot impossible */
	bindMounts: string[];
	/** null: the user has to choose one in the settings first */
	storage: string | null;
	checkUrl: string | null;
	/** Update whose snapshot can be restored */
	rollback: { job: string; snapshot: string } | null;
}

/** null if the app cannot update this service at all. */
export function describeUpdate(service: Service, details: ServiceDetails, storages: Overview['storages']): UpdateView | null {
	if (!service.update) return null;
	const db = getDb();
	const jobs = getUpdates().jobsOf(service).slice(0, 10);
	const bindMounts = details.config.ok ? details.config.value.bindMounts : [];
	const storage = chooseStorage(getBackupStorage(db), backupStorages(storages, service.node));
	const saved = getBackupChoice(db, service.vmid);
	// Attempts that ended before the update began changed nothing, so they do not count.
	const last = jobs.find(
		(job) => job.type === 'update' && job.state !== 'running' && job.step !== 'check' && job.step !== 'backup'
	);
	const exists = details.snapshots.ok && details.snapshots.value.some((s) => s.name === last?.snapshot);
	return {
		problem: getUpdates().problem(service.node),
		jobs,
		choice: saved === 'snapshot' && bindMounts.length > 0 ? 'backup' : saved,
		bindMounts,
		storage,
		checkUrl: checkAddress(service),
		rollback: last?.snapshot && exists && !last.rolledBack ? { job: last.id, snapshot: last.snapshot } : null
	};
}

/** The address that tells whether a service works: its own setting, or else the link. */
const checkAddress = (service: Pick<Service, 'vmid' | 'link'>): string | null =>
	internalAddress(getAllServiceSettings(getDb()).get(service.vmid)?.checkUrl ?? service.link);

async function findService(vmid: number): Promise<{ service: Service; overview: Overview }> {
	forget();
	const home = await loadHome();
	if (!home.ok) throw new Refused(`${home.problem.title}. Es ist nichts passiert.`);
	const service = home.value.services.find((entry) => entry.vmid === vmid);
	if (!service) throw new Refused('Diesen Dienst gibt es nicht.');
	if (service.busy) throw new Refused('Für diesen Dienst läuft gerade eine andere Aktion.');
	return { service, overview: home.value.overview };
}

/** Throws Refused with a message for the user. */
export async function startUpdate(vmid: number, choice: BackupChoice, remember: boolean): Promise<void> {
	const { service, overview } = await findService(vmid);
	const config = await attempt(() => getSource().config(service));
	if (!config.ok) throw new Refused(`${config.problem.title}. Es ist nichts passiert.`);
	await getUpdates().start(service, {
		choice,
		remember,
		bindMounts: config.value.bindMounts,
		storages: backupStorages(overview.storages, service.node),
		checkUrl: checkAddress(service)
	});
	forget();
}

export async function startRollback(vmid: number, jobId: string): Promise<void> {
	const { service } = await findService(vmid);
	await getUpdates().rollback(service, jobId, checkAddress(service));
	forget();
}

export async function markJobSeen(vmid: number, jobId: string): Promise<void> {
	const { service } = await findService(vmid);
	getUpdates().markSeen(service, jobId);
}

/** Part of a log, null if there is no such job. Throws HelperError. */
export async function readJobLog(vmid: number, jobId: string, from: number): Promise<LogChunk | null> {
	const guest = (await getSource().overview()).guests.find((entry) => entry.vmid === vmid);
	return guest ? getUpdates().log(guest, jobId, from) : null;
}

/** What a container has logged itself. The app does not keep it. */
export async function readContainerLog(vmid: number): Promise<Result<string>> {
	const overview = await attempt(() => getSource().overview());
	if (!overview.ok) return overview;
	const guest = overview.value.guests.find((entry) => entry.vmid === vmid);
	try {
		if (guest?.type !== 'lxc') throw new HelperError('refused', `Kein Container ${vmid}`, 'not_here');
		if (vmid === getConfig().ownVmid) throw new HelperError('refused', `VMID ${vmid}`, 'own_container');
		return { ok: true, value: await getUpdates().containerLog(guest) };
	} catch (error) {
		return { ok: false, problem: explainHelperError(error) };
	}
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
