import type { DatabaseSync } from 'node:sqlite';
import { isUpdatable, noUpdateReason } from '../../updates.ts';
import type { AttentionItem, BackupChoice, BackupJob, Guest, Job, Problem, Service, StorageInfo, UpdateInfo } from '../../types.ts';
import { getPoolLimit, setBackupChoice } from '../db/settings.ts';
import { HelperError, type HelperOrder, type HelperSource, type LogChunk } from '../helper/source.ts';
import { internalAddress } from './input.ts';
import { explainHelperError, explainJob } from './job-text.ts';
import { Refused } from './power.ts';
import type { Releases } from './releases.ts';

const INFO_TTL = 30 * 60_000;
/** After an error, a host is left alone for a while. */
const RETRY_AFTER = 15_000;
/** Pages do not wait longer than this for a slow helper. They show what is known. */
const PATIENCE = 1_000;

export interface UpdatesDeps {
	helper: HelperSource;
	releases: Releases;
	db: DatabaseSync;
	ownVmid: number | null;
	/** How long jobs are remembered before the helper is asked again */
	jobsTtl?: number;
}

export interface UpdateOptions {
	choice: BackupChoice;
	bindMounts: string[];
	/** Where a backup goes. null: Proxmox has no storage for it on this host. */
	storage: string | null;
	checkUrl: string | null;
}

/** Something that is loaded in the background and keeps its last good value. */
class Remembered<T> {
	value: T | null = null;
	problem: Problem | null = null;
	#loading: Promise<void> | null = null;
	#nextAt = 0;
	readonly #load: () => Promise<T>;
	readonly #ttl: number;

	constructor(ttl: number, load: () => Promise<T>) {
		this.#ttl = ttl;
		this.#load = load;
	}
	set(value: T) {
		this.value = value;
		this.problem = null;
		this.#nextAt = Date.now() + this.#ttl;
	}
	/** Loads again if it is time to. The promise never fails. */
	refresh(force = false): Promise<void> {
		if (this.#loading) return this.#loading;
		if (!force && Date.now() < this.#nextAt) return Promise.resolve();
		this.#loading = this.#load()
			.then((value) => {
				this.value = value;
				this.problem = null;
				this.#nextAt = Date.now() + this.#ttl;
			})
			.catch((error: unknown) => {
				this.problem = explainHelperError(error);
				this.#nextAt = Date.now() + RETRY_AFTER;
			})
			.finally(() => (this.#loading = null));
		return this.#loading;
	}
}

interface HostState {
	jobs: Remembered<Job[]>;
	infos: Remembered<Map<number, UpdateInfo>>;
}

const patiently = (work: Promise<unknown>) => {
	let timer: NodeJS.Timeout;
	const limit = new Promise((resolve) => (timer = setTimeout(resolve, PATIENCE)));
	return Promise.race([work, limit]).finally(() => clearTimeout(timer));
};

/** Updates containers with the helper on their host. The helper keeps the jobs, not the app. */
export function createUpdates({ helper, releases, db, ownVmid, jobsTtl = 900 }: UpdatesDeps) {
	let hosts = new Map<string, HostState>();

	function hostState(node: string): HostState {
		const known = hosts.get(node);
		if (known) return known;
		const state: HostState = {
			jobs: new Remembered(jobsTtl, () => loadJobs(node, state)),
			infos: new Remembered(INFO_TTL, async () => {
				const containers = await helper.containers(node);
				return new Map(
					await Promise.all(containers.map(async (c) => [c.vmid, await releases.compare(c)] as const))
				);
			})
		};
		hosts.set(node, state);
		return state;
	}

	async function loadJobs(node: string, state: HostState): Promise<Job[]> {
		const before = state.jobs.value;
		const jobs = (await helper.jobs(node)).map((job): Job => ({ ...job, node, problem: explainJob(job) }));
		// A finished job may have changed the installed version.
		const ended = before?.some((job) => job.state === 'running' && jobs.find((j) => j.id === job.id)?.state !== 'running');
		if (ended) void state.infos.refresh(true);
		return jobs;
	}

	const jobsOf = (guest: Pick<Guest, 'vmid' | 'node'>) =>
		(hosts.get(guest.node)?.jobs.value ?? []).filter((job) => job.vmid === guest.vmid);
	const active = (guest: Pick<Guest, 'vmid' | 'node'>) =>
		jobsOf(guest).find((job) => job.state === 'running') ?? null;

	function isSeen(id: string): boolean {
		return db.prepare('SELECT 1 FROM seen_jobs WHERE id = ?').get(id) !== undefined;
	}

	function checkTarget(guest: Guest) {
		if (guest.vmid === ownVmid) throw new Refused('In diesem Container läuft die App selbst. Sie aktualisiert ihn nie.');
		const reason = noUpdateReason({ ...guest, isOwn: false });
		if (reason) throw new Refused(reason);
		if (active(guest)) throw new Refused('Für diesen Dienst läuft schon ein Update.');
	}

	/** Checks everything the app knows before an update. Throws Refused. */
	function prepare(guest: Guest, options: UpdateOptions): Extract<HelperOrder, { type: 'update' }> {
		checkTarget(guest);
		if (guest.status !== 'running') throw new Refused('Der Dienst läuft nicht. Starte ihn zuerst.');
		const { choice } = options;
		if (choice === 'snapshot' && options.bindMounts.length > 0) {
			throw new Refused('Ein Snapshot geht hier nicht. Wähle stattdessen „Backup“.');
		}
		const storage = choice === 'backup' ? options.storage : null;
		if (choice === 'backup' && !storage) {
			throw new Refused('In Proxmox gibt es auf diesem Host keinen Speicher für Backups.');
		}
		const checkUrl = internalAddress(options.checkUrl);
		return {
			type: 'update',
			vmid: guest.vmid,
			backup: choice,
			poolLimit: getPoolLimit(db),
			...(storage ? { storage } : {}),
			...(checkUrl ? { checkUrl } : {})
		};
	}

	async function order(guest: Guest, request: Parameters<HelperSource['start']>[1]) {
		const { jobs } = hostState(guest.node);
		try {
			await helper.start(guest.node, request);
		} catch (error) {
			void jobs.refresh(true);
			const { title, hint } = explainHelperError(error);
			throw new Refused(`${title}. ${hint}`);
		}
		await patiently(jobs.refresh(true));
	}

	return {
		/** Brings the jobs of all hosts up to date, but never blocks a page for long. */
		async sync(nodes: string[]): Promise<void> {
			const present = nodes.filter((node) => helper.has(node)).map(hostState);
			for (const { infos } of present) void infos.refresh();
			await patiently(Promise.all(present.map(({ jobs }) => jobs.refresh())));
		},
		/** Asks the helpers and GitHub now, and waits for the answers. The promise never fails. */
		async refreshInfo(nodes: string[]): Promise<void> {
			await Promise.all(nodes.filter((node) => helper.has(node)).map((node) => hostState(node).infos.refresh(true)));
		},
		info(guest: Guest): UpdateInfo | null {
			if (!isUpdatable(guest) || guest.vmid === ownVmid) return null;
			if (!helper.has(guest.node)) return { state: 'unknown', reason: 'Dafür fehlt der Update-Helfer auf dem Host.' };
			if (guest.status !== 'running') return { state: 'unknown', reason: 'Der Dienst läuft nicht.' };
			const infos = hosts.get(guest.node)?.infos;
			const found = infos?.value?.get(guest.vmid);
			if (found) return found;
			if (infos?.problem) return { state: 'unknown', reason: `${infos.problem.title}.` };
			// Not in the list yet, for example because it has just been started.
			return infos?.value ? { state: 'unknown', reason: 'Die Version wird beim nächsten Abgleich geprüft.' } : { state: 'checking' };
		},
		active,
		jobsOf,
		/** null if the helper on this host works */
		problem(node: string): Problem | null {
			if (!helper.has(node)) return explainHelperError(new HelperError('missing', `Kein Eintrag für ${node} in HELPERS`));
			return hosts.get(node)?.jobs.problem ?? null;
		},
		attention(services: Service[]): AttentionItem[] {
			return services.flatMap((service): AttentionItem[] => {
				const latest = jobsOf(service).find((job) => job.type !== 'cleanup');
				if (!latest?.problem || latest.state === 'running' || isSeen(latest.id)) return [];
				return [
					{
						id: `job-${latest.id}`,
						tone: 'warn',
						title: `${service.title}: ${latest.problem.title}`,
						text: latest.problem.hint,
						target: { kind: 'service', vmid: service.vmid }
					}
				];
			});
		},
		markSeen(guest: Pick<Guest, 'vmid' | 'node'>, id: string) {
			if (!jobsOf(guest).some((job) => job.id === id)) return;
			db.prepare('INSERT OR IGNORE INTO seen_jobs (id, at) VALUES (?, ?)').run(id, Date.now());
		},
		/** Starts an update. The helper checks everything again. Throws Refused. */
		async start(guest: Guest, options: UpdateOptions & { remember: boolean }): Promise<void> {
			await order(guest, prepare(guest, options));
			if (options.remember) setBackupChoice(db, guest.vmid, options.choice);
		},
		prepare,
		/** Sends a prepared order. The same `ref` never starts twice. Throws HelperError. */
		async send(node: string, order: HelperOrder): Promise<void> {
			if (order.vmid === ownVmid) throw new Refused('In diesem Container läuft die App selbst.');
			await helper.start(node, order);
		},
		/** Asks the helper right now instead of using what is known. Throws HelperError. */
		async fetchJobs(node: string): Promise<Job[]> {
			const state = hostState(node);
			const jobs = await loadJobs(node, state);
			state.jobs.set(jobs);
			return jobs;
		},
		/** Goes back to the snapshot of one update. Throws Refused. */
		async rollback(guest: Guest, jobId: string, address: string | null): Promise<void> {
			checkTarget(guest);
			const job = jobsOf(guest).find((entry) => entry.id === jobId);
			if (!job?.snapshot || job.type !== 'update') throw new Refused('Zu diesem Update gibt es keinen Snapshot.');
			const checkUrl = internalAddress(address);
			await order(guest, { type: 'rollback', vmid: guest.vmid, job: job.id, ...(checkUrl ? { checkUrl } : {}) });
		},
		async log(guest: Pick<Guest, 'vmid' | 'node'>, id: string, from: number): Promise<LogChunk | null> {
			return jobsOf(guest).some((job) => job.id === id) ? helper.log(guest.node, id, from) : null;
		},
		containerLog: (guest: Pick<Guest, 'vmid' | 'node'>): Promise<string> => helper.containerLog(guest.node, guest.vmid),
		clear() {
			hosts = new Map();
			db.exec('DELETE FROM seen_jobs');
		}
	};
}

export type Updates = ReturnType<typeof createUpdates>;

/**
 * Where Proxmox would put a backup of this container: the storage of the job
 * that already covers it. Without such a job, the storage with the most free space.
 */
export function backupStorage(guest: Pick<Guest, 'vmid' | 'node'>, storages: StorageInfo[], jobs: BackupJob[]): string | null {
	const usable = storages.filter(
		(s) => s.available && s.content.includes('backup') && (s.node === null || s.node === guest.node)
	);
	const job = jobs.find(
		(entry) =>
			(entry.node === null || entry.node === guest.node) &&
			(entry.all ? !entry.exclude.includes(guest.vmid) : entry.vmids.includes(guest.vmid)) &&
			usable.some((s) => s.name === entry.storage)
	);
	if (job) return job.storage;
	const free = (s: StorageInfo) => (s.size ?? 0) - (s.used ?? 0);
	return usable.toSorted((a, b) => free(b) - free(a))[0]?.name ?? null;
}
