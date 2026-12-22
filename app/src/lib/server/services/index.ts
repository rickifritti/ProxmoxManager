import type {
	AttentionItem,
	GuestConfig,
	HistoryPoint,
	HistoryRange,
	Operation,
	Overview,
	PowerAction,
	Result,
	Service,
	Snapshot,
	Task
} from '../../types.ts';
import { cached } from '../cache.ts';
import { getConfig } from '../config.ts';
import { getDb } from '../db/index.ts';
import { getAllServiceSettings, getPoolLimit } from '../db/settings.ts';
import { createDemoSource, type DemoScenario } from '../proxmox/demo.ts';
import { createRealSource } from '../proxmox/real.ts';
import { toProblem, type ProxmoxSource } from '../proxmox/source.ts';
import { isConsole, powerActionOf } from '../../tasks.ts';
import { assess, headline, toService } from './health.ts';
import { createPower, Refused, type Power } from './power.ts';

let demoScenario: DemoScenario = 'problems';
export const getDemoScenario = () => demoScenario;
export function setDemoScenario(scenario: DemoScenario) {
	demoScenario = scenario;
	getPower().clear();
	getSource();
	demo?.reset();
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
					turnedOff: turnedOff.has(guest.vmid)
				});
			})
			.sort((a, b) => a.title.localeCompare(b.title, 'de'));
		const items = assess(overview, services, poolLimit);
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
	addresses: Result<string[]>;
	history: Result<HistoryPoint[]>;
	inBackupJob: Result<boolean>;
}

/** Each part may fail on its own, so one error does not hide the rest of the page. */
export async function loadDetails(service: Service, range: HistoryRange): Promise<ServiceDetails> {
	const proxmox = getSource();
	const [config, snapshots, addresses, history, inBackupJob] = await Promise.all([
		attempt(() => proxmox.config(service)),
		attempt(() => proxmox.snapshots(service)),
		attempt(async () => (service.status === 'running' ? proxmox.addresses(service) : [])),
		attempt(() => proxmox.history(service, range)),
		attempt(async () => !(await proxmox.withoutBackupJob()).has(service.vmid))
	]);
	return { config, snapshots, addresses, history, inBackupJob };
}
