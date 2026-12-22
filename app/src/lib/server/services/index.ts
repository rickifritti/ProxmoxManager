import type {
	AttentionItem,
	GuestConfig,
	HistoryPoint,
	HistoryRange,
	Overview,
	Result,
	Service,
	Snapshot
} from '../../types.ts';
import { cached } from '../cache.ts';
import { getConfig } from '../config.ts';
import { getDb } from '../db/index.ts';
import { getAllServiceSettings, getPoolLimit } from '../db/settings.ts';
import { createDemoSource, type DemoScenario } from '../proxmox/demo.ts';
import { createRealSource } from '../proxmox/real.ts';
import { toProblem, type ProxmoxSource } from '../proxmox/source.ts';
import { assess, headline, toService } from './health.ts';

let demoScenario: DemoScenario = 'problems';
export const getDemoScenario = () => demoScenario;
export const setDemoScenario = (scenario: DemoScenario) => void (demoScenario = scenario);

let source: ProxmoxSource | undefined;
function getSource(): ProxmoxSource {
	if (!source) {
		const { proxmox } = getConfig();
		if (proxmox) {
			const real = createRealSource(proxmox);
			// Several open devices share one request to Proxmox.
			source = {
				...real,
				overview: cached(5_000, real.overview),
				withoutBackupJob: cached(60_000, real.withoutBackupJob)
			};
		} else {
			source = createDemoSource(getDemoScenario);
		}
	}
	return source;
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
}

export function loadHome(): Promise<Result<HomeData>> {
	return attempt(async () => {
		const overview = await getSource().overview();
		const db = getDb();
		const settings = getAllServiceSettings(db);
		const poolLimit = getPoolLimit(db);
		const services = overview.guests
			.map((guest) => toService(guest, settings.get(guest.vmid)))
			.sort((a, b) => a.title.localeCompare(b.title, 'de'));
		const items = assess(overview, services, poolLimit);
		return { headline: headline(items, services.length), items, services, overview, poolLimit };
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
