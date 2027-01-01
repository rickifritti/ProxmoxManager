import type { DatabaseSync } from 'node:sqlite';
import { t } from '../../i18n/index.ts';
import { keep, showProblem, type KeptProblem } from '../../i18n/kept.ts';
import { byHandOf, isUpdatable, noUpdate } from '../../updates.ts';
import type { AttentionItem, BackupChoice, BackupJob, Guest, HelperHost, HelperJob, HostOs, Job, NoSnapshot, OsInfo, Problem, Service, StorageInfo, UpdateInfo, UpdateKind } from '../../types.ts';
import { getPoolLimit, setBackupChoice } from '../db/settings.ts';
import { HelperError, type HelperHostSystem, type HelperOrder, type HelperSource, type HelperSystem, type LogChunk } from '../helper/source.ts';
import { readSourceTrouble, type SourceTrouble } from '../helper/package-sources.ts';
import { internalAddress } from './input.ts';
import { asSentence, explainHelperError, helperProblem, jobProblem, leavesServiceDown, leftSourceOut } from './job-text.ts';
import { Refused } from './power.ts';
import { showInfo, type KeptInfo, type Releases } from './releases.ts';
import { cautionFor } from './script-cautions.ts';
import { packageVersions } from './script-versions.ts';

const INFO_TTL = 30 * 60_000;
/** The helper remembers these itself, so asking often costs nothing. */
const SYSTEMS_TTL = 20_000;
const BUILD_TTL = 10_000;
/** Listing them can wake up a storage, so it is not done often. */
const FILES_TTL = 30 * 60_000;
/** After an error, a host is left alone for a while. */
const RETRY_AFTER = 15_000;
/** Pages do not wait longer than this for a slow helper. They show what is known. */
const PATIENCE = 1_000;
/** How many logs are read at once to find out which package source is missing */
const MAX_LOGS = 10;
/** How many parts of such a log are read. The answer stands before the packages, so this is plenty. */
const MAX_CHUNKS = 4;

export interface UpdatesDeps {
	helper: HelperSource;
	releases: Releases;
	db: DatabaseSync;
	ownVmid: number | null;
	/** How long jobs are remembered before the helper is asked again */
	jobsTtl?: number;
	/** Checksum of the helper that belongs to this app. Left out: not known. */
	helperBuild?: string | null;
}

export interface UpdateOptions {
	/** Left out: the app */
	kind?: UpdateKind;
	choice: BackupChoice;
	noSnapshot: NoSnapshot | null;
	/** Where a backup goes. null: Proxmox has no storage for it on this host. */
	storage: string | null;
	checkUrl: string | null;
	/** Only has an effect with a snapshot and an address to check */
	autoRollback?: boolean;
}

/** The backups that exist as files, by VMID */
export interface BackupFiles {
	/** When they were listed. Unix time in seconds, like the start of each backup. */
	at: number;
	starts: Map<number, number[]>;
}

/** Something that is loaded in the background and keeps its last good value. */
class Remembered<T> {
	value: T | null = null;
	problem: KeptProblem | null = null;
	/** The helper is there, but refuses the token or the address of the app */
	rejected = false;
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
				this.rejected = false;
				this.#nextAt = Date.now() + this.#ttl;
			})
			.catch((error: unknown) => {
				this.problem = helperProblem(error);
				this.rejected = error instanceof HelperError && error.kind === 'auth';
				this.#nextAt = Date.now() + RETRY_AFTER;
			})
			.finally(() => (this.#loading = null));
		return this.#loading;
	}
}

/** As it is remembered. It gets its language when someone looks at it. */
export type KeptJob = Omit<Job, 'problem'> & { problem: KeptProblem | null };
const showJob = (job: KeptJob): Job => ({ ...job, problem: job.problem && showProblem(job.problem) });

interface HostState {
	jobs: Remembered<KeptJob[]>;
	/** What the logs say about package sources, by job. A finished log never changes, so each is read once. */
	sources: Map<string, SourceTrouble>;
	infos: Remembered<Map<number, KeptInfo>>;
	/** The community script of each container */
	scripts: Map<number, string>;
	systems: Remembered<Map<number, HelperSystem>>;
	build: Remembered<{ build: string | null }>;
	/** `raw` is null if the helper is too old to look at its host. */
	own: Remembered<{ raw: HelperHostSystem | null }>;
	/** `list` is null until all storages could be read once. */
	files: Remembered<{ list: BackupFiles | null }>;
}

const PROXMOX_KERNEL = /^(proxmox|pve)-kernel-\d/;

function toHostOs(system: HelperHostSystem): HostOs {
	const { name, packages, security, checkedAt, incomplete, enterprise } = system;
	if (checkedAt === null) return { state: 'checking' };
	if (system.error === 'sources') return { state: 'unknown', reason: t().updates.reasons.hostSources, enterprise };
	if (system.error) return { state: 'unknown', reason: t().updates.reasons.hostFailed, enterprise: false };
	if (packages === 0) return { state: 'current', name, checkedAt };
	return { state: 'available', name, packages, security, kernel: (system.list ?? []).some((entry) => PROXMOX_KERNEL.test(entry.name)), incomplete, enterprise };
}

/** The update command of some apps only updates the packages of the system. What waits there is already known. */
function fromPackages({ names, installed }: Extract<KeptInfo, { state: 'packages' }>, system: HelperSystem | undefined): UpdateInfo {
	const { reasons } = t().updates;
	if (system?.supported === false) return { state: 'unknown', reason: reasons.cannotCompare };
	if (!system || system.checkedAt === null) return { state: 'checking' };
	const waiting = system.list?.find(({ name, from }) => from && names.includes(name.split(':')[0]!));
	if (waiting) {
		const [from, to] = packageVersions(waiting.from!, waiting.to);
		return { state: 'available', installed: from, latest: to };
	}
	if (system.error) return { state: 'unknown', reason: system.error === 'sources' ? reasons.sources : reasons.failed };
	// A helper that is too old does not say whether the app is one of these packages at all.
	if (!installed || (system.packages > 0 && !system.list)) return { state: 'unknown', reason: reasons.packages };
	return { state: 'current', installed: packageVersions(installed, installed)[0] };
}

function toOsInfo(system: HelperSystem): OsInfo | null {
	const { name, packages, security, other, checkedAt } = system;
	if (!system.supported) return null;
	if (checkedAt === null) return { state: 'checking' };
	if (system.error === 'sources') return { state: 'unknown', reason: t().updates.reasons.sources };
	if (system.error) return { state: 'unknown', reason: t().updates.reasons.failed };
	return packages > 0 ? { state: 'available', name, packages, security, other } : { state: 'current', name, checkedAt };
}

const patiently = (work: Promise<unknown>) => {
	let timer: NodeJS.Timeout;
	const limit = new Promise((resolve) => (timer = setTimeout(resolve, PATIENCE)));
	return Promise.race([work, limit]).finally(() => clearTimeout(timer));
};

/**
 * The update that a rollback would undo: the newest one. Attempts that ended before
 * the update began changed nothing, so they do not count.
 */
export const lastUpdate = <J extends HelperJob>(jobs: J[]): J | undefined =>
	jobs.find((job) => job.type === 'update' && job.state !== 'running' && job.step !== 'check' && job.step !== 'backup');

/** Updates containers with the helper on their host. The helper keeps the jobs, not the app. */
export function createUpdates({ helper, releases, db, ownVmid, jobsTtl = 900, helperBuild = null }: UpdatesDeps) {
	let hosts = new Map<string, HostState>();

	function hostState(node: string): HostState {
		const known = hosts.get(node);
		if (known) return known;
		const state: HostState = {
			jobs: new Remembered(jobsTtl, () => loadJobs(node, state)),
			sources: new Map(),
			scripts: new Map(),
			infos: new Remembered(INFO_TTL, async () => {
				const containers = await helper.containers(node);
				for (const { vmid, script } of containers) state.scripts.set(vmid, script);
				return new Map(
					await Promise.all(containers.map(async (c) => [c.vmid, await releases.compare(c)] as const))
				);
			}),
			systems: new Remembered(SYSTEMS_TTL, () => loadSystems(node, false)),
			build: new Remembered(BUILD_TTL, async () => ({ build: await helper.build(node) })),
			own: new Remembered(SYSTEMS_TTL, async () => {
				try {
					return { raw: await helper.hostSystem(node) };
				} catch (error) {
					if (error instanceof HelperError && error.code === 'outdated') return { raw: null };
					throw error;
				}
			}),
			files: new Remembered(FILES_TTL, () => loadFiles(node, state))
		};
		hosts.set(node, state);
		return state;
	}

	const loadSystems = async (node: string, wait: boolean) =>
		new Map((await helper.systems(node, wait)).map((system) => [system.vmid, system] as const));

	async function loadFiles(node: string, state: HostState): Promise<{ list: BackupFiles | null }> {
		const at = Math.floor(Date.now() / 1000);
		// If a storage is missing, the last complete list is still the best one.
		const before = { list: state.files.value?.list ?? null };
		try {
			const { complete, files } = await helper.backupFiles(node);
			if (!complete) return before;
			const starts = new Map<number, number[]>();
			for (const file of files) starts.set(file.vmid, [...(starts.get(file.vmid) ?? []), file.at]);
			return { list: { at, starts } };
		} catch (error) {
			// A helper from before v1.4.0 cannot list them.
			if (error instanceof HelperError && error.code === 'outdated') return before;
			throw error;
		}
	}

	/** The helper only says that a source is missing. Which one and why is in the log. */
	async function readSources(node: string, { sources }: HostState, jobs: HelperJob[]) {
		const unread = jobs.filter((job) => leftSourceOut(job) && !sources.has(job.id)).slice(0, MAX_LOGS);
		await Promise.all(
			unread.map(async ({ id }) => {
				try {
					let text = '';
					let from = 0;
					for (let i = 0; i < MAX_CHUNKS; i++) {
						const chunk = await helper.log(node, id, from);
						text += chunk.text;
						if (!chunk.running || chunk.next <= from) break;
						from = chunk.next;
					}
					sources.set(id, readSourceTrouble(text));
				} catch (error) {
					// The general text is good enough. Only a log that is gone is not asked for again.
					if (error instanceof HelperError && error.kind === 'refused') sources.set(id, readSourceTrouble(''));
				}
			})
		);
	}

	async function loadJobs(node: string, state: HostState): Promise<KeptJob[]> {
		const before = state.jobs.value;
		const found = await helper.jobs(node);
		await readSources(node, state, found);
		const jobs = found.map((job): KeptJob => ({
			...job,
			node,
			// The update went through and the service works. That a source was left out is said by the problem.
			state: leftSourceOut(job) ? 'done' : job.state,
			problem: jobProblem(job, state.sources.get(job.id))
		}));
		// A finished job may have changed the installed version.
		const ended = before?.some((job) => job.state === 'running' && jobs.find((j) => j.id === job.id)?.state !== 'running');
		if (ended) {
			void state.infos.refresh(true);
			void state.systems.refresh(true);
		}
		return jobs;
	}

	const keptJobsOf = (guest: Pick<Guest, 'vmid' | 'node'>) =>
		(hosts.get(guest.node)?.jobs.value ?? []).filter((job) => job.vmid === guest.vmid);
	const jobsOf = (guest: Pick<Guest, 'vmid' | 'node'>): Job[] => keptJobsOf(guest).map(showJob);
	const active = (guest: Pick<Guest, 'vmid' | 'node'>) =>
		keptJobsOf(guest).find((job) => job.state === 'running') ?? null;

	/** Whether the last update of the system has found a source that needs consent */
	function needsConsent(guest: Pick<Guest, 'vmid' | 'node'>): boolean {
		const last = keptJobsOf(guest).find((job) => job.type === 'update' && job.kind === 'os' && job.state !== 'running');
		return last !== undefined && (hosts.get(guest.node)?.sources.get(last.id)?.changed.length ?? 0) > 0;
	}

	function isSeen(id: string): boolean {
		return db.prepare('SELECT 1 FROM seen_jobs WHERE id = ?').get(id) !== undefined;
	}

	function checkTarget(guest: Guest, kind: UpdateKind | null) {
		if (guest.vmid === ownVmid) throw new Refused(keep((texts) => texts.updates.refused.own));
		// The helper knows the system of the container and has the last word.
		const os = guest.type === 'lxc' && hosts.get(guest.node)?.systems.value?.get(guest.vmid)?.supported !== false;
		if (kind === 'os' && !os) throw new Refused(keep((texts) => texts.updates.refused.system));
		const why = kind === 'app' ? noUpdate({ ...guest, isOwn: false }) : null;
		if (why) throw new Refused(keep((texts) => texts.updates.impossible[why]));
		const info = kind === 'app' ? hosts.get(guest.node)?.infos.value?.get(guest.vmid) : undefined;
		if (info?.state === 'unknown' && info.byHand) throw new Refused(info.reason);
		if (active(guest)) throw new Refused(keep((texts) => texts.updates.refused.alreadyUpdating));
	}

	/** Checks everything the app knows before an update. Throws Refused. */
	function prepare(guest: Guest, options: UpdateOptions): Extract<HelperOrder, { type: 'update' }> {
		const { choice, kind = 'app' } = options;
		checkTarget(guest, kind);
		if (guest.status !== 'running') throw new Refused(keep((texts) => texts.updates.refused.notRunning));
		if (choice === 'snapshot' && options.noSnapshot) {
			throw new Refused(keep((texts) => texts.updates.refused.noSnapshot));
		}
		const storage = choice === 'backup' ? options.storage : null;
		if (choice === 'backup' && !storage) {
			throw new Refused(keep((texts) => texts.updates.refused.noStorage));
		}
		const checkUrl = internalAddress(options.checkUrl);
		return {
			type: 'update',
			...(kind === 'os' ? { kind } : {}),
			vmid: guest.vmid,
			backup: choice,
			poolLimit: getPoolLimit(db),
			...(storage ? { storage } : {}),
			...(checkUrl ? { checkUrl } : {}),
			...(options.autoRollback && kind === 'app' && choice === 'snapshot' && checkUrl ? { autoRollback: true } : {})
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

	/** What to know before the update of this app */
	function withCaution(guest: Guest, info: UpdateInfo): UpdateInfo {
		const host = hosts.get(guest.node);
		const script = host?.scripts.get(guest.vmid);
		if (!script || info.state === 'checking' || byHandOf(info)) return info;
		const caution = cautionFor({
			script,
			installed: info.state === 'unknown' ? null : info.installed,
			latest: info.state === 'available' ? info.latest : null,
			system: host?.systems.value?.get(guest.vmid)?.name ?? null,
			stops: releases.stops(script),
			waiting: info.state !== 'current'
		});
		return caution ? { ...info, caution } : info;
	}

	return {
		/** Brings the jobs of all hosts up to date, but never blocks a page for long. */
		async sync(nodes: string[]): Promise<void> {
			const present = nodes.filter((node) => helper.has(node)).map(hostState);
			for (const { infos, systems, own, files } of present) {
				void infos.refresh();
				void systems.refresh();
				void own.refresh();
				void files.refresh();
			}
			await patiently(Promise.all(present.flatMap(({ jobs, build }) => [jobs.refresh(), build.refresh()])));
		},
		/** Asks the helpers and GitHub now, and waits for the answers. The promise never fails. */
		async refreshInfo(nodes: string[]): Promise<void> {
			await Promise.all(nodes.filter((node) => helper.has(node)).map((node) => hostState(node).infos.refresh(true)));
		},
		/** Looks for new packages in all containers that have not been checked for hours. Can take minutes. Never fails. */
		async refreshSystems(nodes: string[]): Promise<void> {
			await Promise.all(
				nodes.filter((node) => helper.has(node)).map(async (node) => {
					const { systems } = hostState(node);
					try {
						systems.set(await loadSystems(node, true));
					} catch (error) {
						systems.problem = helperProblem(error);
					}
				})
			);
		},
		/** Whether the systems on this host could not be asked */
		systemsFailed: (node: string): boolean => Boolean(hosts.get(node)?.systems.problem),
		os(guest: Guest): OsInfo | null {
			if (guest.type !== 'lxc' || guest.vmid === ownVmid) return null;
			if (!helper.has(guest.node)) return { state: 'unknown', reason: t().updates.reasons.noHelper };
			const systems = hosts.get(guest.node)?.systems;
			const found = systems?.value?.get(guest.vmid);
			if (found?.supported === false) return null;
			if (guest.status !== 'running') return { state: 'unknown', reason: t().updates.reasons.notRunning };
			if (systems?.problem) return { state: 'unknown', reason: asSentence(systems.problem.title) };
			if (found?.error === 'sources' && needsConsent(guest)) return { state: 'unknown', reason: t().updates.reasons.consent };
			return found ? toOsInfo(found) : { state: 'checking' };
		},
		/** null: not known */
		backupFiles: (node: string): BackupFiles | null => hosts.get(node)?.files.value?.list ?? null,
		/** The packages of a Proxmox host itself */
		hostOs(node: string): { os: HostOs; restart: boolean; raw: HelperHostSystem | null } {
			const unknown = (reason: string): { os: HostOs; restart: boolean; raw: null } => ({ os: { state: 'unknown', reason, enterprise: false }, restart: false, raw: null });
			if (!helper.has(node)) return unknown(t().updates.reasons.noHelper);
			const known = hosts.get(node)?.own;
			if (known?.problem) return unknown(asSentence(known.problem.title));
			if (!known?.value) return { os: { state: 'checking' }, restart: false, raw: null };
			const { raw } = known.value;
			return raw ? { os: toHostOs(raw), restart: raw.restart, raw } : { os: { state: 'outdated' }, restart: false, raw };
		},
		/** The waiting packages as the helper reports them. Undefined: nothing is known yet. */
		/** The community script of a container and its project on GitHub. null if one of them is not known. */
		project(guest: Pick<Guest, 'vmid' | 'node'>): { script: string; repo: string } | null {
			const script = hosts.get(guest.node)?.scripts.get(guest.vmid);
			const repo = script ? releases.project(script) : null;
			return script && repo ? { script, repo } : null;
		},
		system: (guest: Pick<Guest, 'vmid' | 'node'>): HelperSystem | undefined => hosts.get(guest.node)?.systems.value?.get(guest.vmid),
		info(guest: Guest): UpdateInfo | null {
			if (!isUpdatable(guest) || guest.vmid === ownVmid) return null;
			if (!helper.has(guest.node)) return { state: 'unknown', reason: t().updates.reasons.noHelper };
			if (guest.status !== 'running') return { state: 'unknown', reason: t().updates.reasons.notRunning };
			const infos = hosts.get(guest.node)?.infos;
			const found = infos?.value?.get(guest.vmid);
			if (found) return withCaution(guest, found.state === 'packages' ? fromPackages(found, hosts.get(guest.node)?.systems.value?.get(guest.vmid)) : showInfo(found));
			if (infos?.problem) return { state: 'unknown', reason: asSentence(infos.problem.title) };
			// Not in the list yet, for example because it has just been started.
			return infos?.value ? { state: 'unknown', reason: t().updates.reasons.nextCheck } : { state: 'checking' };
		},
		active,
		jobsOf,
		/** Whether the user does not want to hear about the problem of this job any more */
		isSeen,
		helperAddress: (node: string): string | null => helper.address(node),
		helperSharesToken: (node: string): boolean => helper.sharesToken(node),
		/** Whether the helper on this host belongs to this release of the app */
		helperState(node: string): { state: Exclude<HelperHost['state'], 'offline'>; problem: Problem | null; rejected?: boolean } {
			if (!helper.has(node)) return { state: 'missing', problem: null };
			const known = hosts.get(node)?.build;
			if (known?.problem) return { state: 'problem', problem: showProblem(known.problem), rejected: known.rejected };
			if (!known?.value) return { state: 'checking', problem: null };
			const { build } = known.value;
			// Only helpers from before this check have none, so they are old for sure.
			if (build === null) return { state: 'outdated', problem: null };
			if (build === '' || helperBuild === null) return { state: 'unknown', problem: null };
			return { state: build === helperBuild ? 'current' : 'outdated', problem: null };
		},
		/** null if the helper on this host works */
		problem(node: string): Problem | null {
			if (!helper.has(node)) return explainHelperError(new HelperError('missing', `No entry for ${node} in HELPERS`));
			const problem = hosts.get(node)?.jobs.problem;
			return problem ? showProblem(problem) : null;
		},
		attention(services: Service[]): AttentionItem[] {
			return services.flatMap((service): AttentionItem[] => {
				const latest = jobsOf(service).find((job) => job.type !== 'cleanup');
				if (!latest?.problem || latest.state === 'running' || isSeen(latest.id)) return [];
				return [
					{
						id: `job-${latest.id}`,
						tone: leavesServiceDown(latest) ? 'bad' : 'warn',
						title: `${service.title}: ${latest.problem.title}`,
						text: latest.problem.hint,
						target: { kind: 'service', vmid: service.vmid }
					}
				];
			});
		},
		markSeen(guest: Pick<Guest, 'vmid' | 'node'>, id: string) {
			if (!keptJobsOf(guest).some((job) => job.id === id)) return;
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
			if (order.vmid === ownVmid) throw new Refused(keep((texts) => texts.updates.refused.own));
			await helper.start(node, order);
		},
		/** Asks the helper right now instead of using what is known. Throws HelperError. */
		async fetchJobs(node: string): Promise<KeptJob[]> {
			const state = hostState(node);
			const jobs = await loadJobs(node, state);
			state.jobs.set(jobs);
			return jobs;
		},
		/** Goes back to the snapshot of one update. Throws Refused. */
		async rollback(guest: Guest, jobId: string, address: string | null): Promise<void> {
			checkTarget(guest, null);
			const job = keptJobsOf(guest).find((entry) => entry.id === jobId);
			if (!job?.snapshot || job.type !== 'update') throw new Refused(keep((texts) => texts.updates.refused.snapshotGone));
			// The same request can arrive twice. The second one would throw away what is new since the first.
			if (job.rolledBack || lastUpdate(keptJobsOf(guest))?.id !== job.id) {
				throw new Refused(keep((texts) => texts.updates.refused.notUndoable));
			}
			const checkUrl = internalAddress(address);
			await order(guest, { type: 'rollback', vmid: guest.vmid, job: job.id, ...(checkUrl ? { checkUrl } : {}) });
		},
		async log(guest: Pick<Guest, 'vmid' | 'node'>, id: string, from: number): Promise<LogChunk | null> {
			return keptJobsOf(guest).some((job) => job.id === id) ? helper.log(guest.node, id, from) : null;
		},
		containerLog: (guest: Pick<Guest, 'vmid' | 'node'>): Promise<string> => helper.containerLog(guest.node, guest.vmid),
		clear() {
			hosts = new Map();
			db.exec('DELETE FROM seen_jobs; DELETE FROM skipped_versions');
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
