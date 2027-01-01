import type { DatabaseSync } from 'node:sqlite';
import { listed, t } from '../../i18n/index.ts';
import type { Attempt, AttentionItem, BackupInfo, FailedJob, Guest, Service, Task, TaskResults } from '../../types.ts';
import { ProxmoxError, type ProxmoxSource } from '../proxmox/source.ts';
import type { BackupFiles } from './updates.ts';

const DAY = 86_400;
/** A new guest cannot have a backup yet. Within a day, a daily job has reached it. */
const NEW = DAY;
/** How far back the first look goes */
const LOOK_BACK = 90 * DAY;
/** Later looks overlap, because a task is listed by its start but only counts once it has ended. */
const OVERLAP = 2 * DAY;
const KEEP = 400 * DAY;
const REFRESH_MS = 60_000;
const RETRY_MS = 15_000;
/** Pages do not wait longer than this. They show what is known. */
const PATIENCE_MS = 1_000;
/** The clocks of a host and of the app do not have to be the same to the second. */
const SLACK = 5 * 60;

const KINDS: Record<string, 'backup' | 'snapshot' | 'created'> = {
	vzdump: 'backup',
	vzsnapshot: 'snapshot',
	qmsnapshot: 'snapshot',
	vzcreate: 'created',
	qmcreate: 'created'
};

export type GuestResult = Attempt & { vmid: number };

const localTime = (text: string) => Date.parse(`${text.replace(' ', 'T')}Z`) / 1000;

/**
 * Reads from the log of vzdump how each guest went. The list of tasks is not
 * enough: it only has one result for the whole job, and no VMIDs if there are several.
 */
export function parseBackupLog(lines: string[], { startedAt, endedAt }: { startedAt: number; endedAt: number }): GuestResult[] {
	const found = new Map<number, { ok: boolean; error: string | null; time: number | null }>();
	let current: number | null = null;
	let begin: number | null = null;
	for (const line of lines) {
		const started = /^INFO: Starting Backup of VM (\d+) /.exec(line);
		const finished = /^INFO: Finished Backup of VM (\d+) /.exec(line);
		const failed = /^ERROR: Backup of VM (\d+) failed - (.*)$/.exec(line);
		const stamp = /^INFO: (?:Backup finished|Failed) at (\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)$/.exec(line);
		const begun = /^INFO: Backup started at (\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)$/.exec(line);
		if (begun) begin ??= localTime(begun[1]!);
		else if (started) {
			current = Number(started[1]);
			// Stays like this if the job is stopped in the middle.
			found.set(current, { ok: false, error: 'interrupted by signal', time: null });
		} else if (finished) {
			current = Number(finished[1]);
			found.set(current, { ok: true, error: null, time: null });
		} else if (failed) {
			current = Number(failed[1]);
			found.set(current, { ok: false, error: failed[2]!.trim() || 'unknown error', time: null });
		} else if (stamp && current !== null) {
			found.get(current)!.time = localTime(stamp[1]!);
		}
	}
	// The log uses the clock of the host without naming its time zone. The last
	// guest is done right before the task ends, which gives the difference. If the
	// job was stopped, the start is the best guess.
	const last = current === null ? null : found.get(current)!.time;
	const quarters = (seconds: number) => Math.round(seconds / 900) * 900;
	const offset = last !== null ? quarters(last - endedAt) : begin !== null ? quarters(begin - startedAt) : 0;
	return [...found].map(([vmid, { ok, error, time }]) => ({
		vmid,
		ok,
		error,
		at: time === null ? endedAt : Math.min(time - offset, endedAt)
	}));
}

interface Outcome {
	results: GuestResult[];
	/** Set if the job failed before it reached any guest */
	error: string | null;
}

/** What a finished task means for the guests. `lines` is only needed for backups. */
export function readOutcome(task: Task, lines: string[]): Outcome {
	const endedAt = task.endedAt ?? task.startedAt;
	const ok = task.state !== 'failed';
	const results = task.type === 'vzdump' ? parseBackupLog(lines, { startedAt: task.startedAt, endedAt }) : [];
	if (results.length > 0) return { results, error: null };
	const error = ok ? null : (task.result ?? 'unknown error');
	if (task.vmid !== null) return { results: [{ vmid: task.vmid, at: endedAt, ok, error }], error: null };
	// "job errors" means that guests were reached, but the log is gone.
	return { results: [], error: task.type === 'vzdump' && error !== 'job errors' ? error : null };
}

export interface History {
	backup: Attempt | null;
	/** The newest one whose file still exists, as far as that is known */
	lastSuccess: number | null;
	/** The file of the newest successful backup is gone */
	missing: boolean;
	snapshot: Attempt | null;
	/** When the guest was created. 0: not known, for example because it was cloned or restored. */
	created: number;
}

export interface BackupRules {
	days: number;
	exempt: boolean;
	/** All logs of the host have been read */
	complete: boolean;
	/** They could not be read */
	unreadable: boolean;
	running: boolean;
	/** Unix time in seconds */
	now: number;
}

/** Only a backup makes it green. A snapshot is lost together with the disk. */
export function judge(history: History, rules: BackupRules): BackupInfo {
	const { states } = t().backups;
	const { backup: last, lastSuccess, missing, snapshot, created } = history;
	const info = { last, lastSuccess, missing, lastSnapshot: snapshot, exempt: rules.exempt, newUntil: null, running: rules.running };
	if (rules.exempt) return { ...info, tone: 'off', label: states.exempt };
	if (last && !last.ok) return { ...info, tone: 'bad', label: states.failed };
	if (lastSuccess === null) {
		if (missing) return { ...info, tone: 'warn', label: states.gone };
		if (rules.now < created + NEW) return { ...info, tone: 'unknown', label: states.new, newUntil: created + NEW };
		if (rules.unreadable) return { ...info, tone: 'unknown', label: states.unknown };
		return rules.complete ? { ...info, tone: 'warn', label: states.none } : { ...info, tone: 'unknown', label: states.checking };
	}
	// Half a day extra: a backup that runs every 7 days is not late just because it takes a while.
	const late = rules.now - lastSuccess > (rules.days + 0.5) * DAY;
	return late ? { ...info, tone: 'warn', label: states.old } : { ...info, tone: 'good', label: states.good };
}

interface NodeState {
	/** Everything that started before this has been read */
	doneUntil: number | null;
	failed: boolean;
	nextAt: number;
	loading: Promise<void> | null;
}

export interface BackupsDeps {
	source: Pick<ProxmoxSource, 'nodeTasks' | 'taskLog'>;
	db: DatabaseSync;
	/** The files on the storages that a host can reach. null: not known. */
	files?: (node: string) => BackupFiles | null;
}

/** Knows how the backups went, from the task logs of the hosts. */
export function createBackups({ source, db, files = () => null }: BackupsDeps) {
	let nodes = new Map<string, NodeState>();
	const seconds = () => Math.floor(Date.now() / 1000);

	function stateOf(node: string): NodeState {
		let state = nodes.get(node);
		if (!state) nodes.set(node, (state = { doneUntil: null, failed: false, nextAt: 0, loading: null }));
		return state;
	}

	function store(task: Task, { results, error }: Outcome) {
		db.exec('BEGIN');
		try {
			db.prepare('INSERT OR IGNORE INTO backup_tasks (upid, node, type, bulk, at, error) VALUES (?, ?, ?, ?, ?, ?)').run(
				task.upid, task.node, task.type, task.vmid === null ? 1 : 0, task.endedAt ?? task.startedAt, error
			);
			const insert = db.prepare(
				'INSERT OR IGNORE INTO backup_results (upid, vmid, kind, at, ok, error) VALUES (?, ?, ?, ?, ?, ?)'
			);
			for (const result of results) {
				insert.run(task.upid, result.vmid, KINDS[task.type]!, result.at, result.ok ? 1 : 0, result.error);
			}
			db.exec('COMMIT');
		} catch (error) {
			db.exec('ROLLBACK');
			throw error;
		}
	}

	async function load(node: string, state: NodeState): Promise<void> {
		const now = seconds();
		const since = state.doneUntil === null ? now - LOOK_BACK : state.doneUntil - OVERLAP;
		const isKnown = db.prepare('SELECT 1 FROM backup_tasks WHERE upid = ?');
		for (const task of await source.nodeTasks(node, since)) {
			if (!KINDS[task.type] || task.state === 'running' || isKnown.get(task.upid)) continue;
			let lines: string[] = [];
			if (task.type === 'vzdump') {
				try {
					lines = await source.taskLog(node, task.upid, true);
				} catch (error) {
					// One broken log must not hide the others. It is tried again later.
					if (error instanceof ProxmoxError && error.kind === 'other') continue;
					throw error;
				}
			}
			if (nodes.get(node) !== state) return;
			store(task, readOutcome(task, lines));
		}
		db.prepare('DELETE FROM backup_tasks WHERE at < ?').run(now - KEEP);
		state.doneUntil = now;
	}

	function refresh(node: string): Promise<void> {
		const state = stateOf(node);
		if (state.loading) return state.loading;
		if (Date.now() < state.nextAt) return Promise.resolve();
		state.loading = load(node, state)
			.then(() => {
				state.failed = false;
				state.nextAt = Date.now() + REFRESH_MS;
			})
			.catch((error: unknown) => {
				if (!(error instanceof ProxmoxError)) console.error(error);
				state.failed = true;
				state.nextAt = Date.now() + RETRY_MS;
			})
			.finally(() => (state.loading = null));
		return state.loading;
	}

	/** A VMID can be used again. What happened to an earlier guest does not count for the new one. */
	function createdAt(vmid: number): number {
		const row = db
			.prepare(`SELECT max(at) AS at FROM backup_results WHERE vmid = ? AND kind = 'created' AND ok = 1`)
			.get(vmid) as { at: number | null };
		return row.at ?? 0;
	}

	/**
	 * The newest successful backup whose file still exists. The logs only tell that it was made.
	 * A file counts as gone only if the host that made it has listed all its storages since then.
	 */
	function existing(vmid: number, created: number): Pick<History, 'lastSuccess' | 'missing'> {
		const query = db.prepare(
			`SELECT r.at, t.node FROM backup_results r JOIN backup_tasks t ON t.upid = r.upid
			 WHERE r.vmid = ? AND r.kind = 'backup' AND r.ok = 1 AND r.at > ? ORDER BY r.at DESC LIMIT ?`
		);
		const read = (limit: number) => query.all(vmid, created, limit) as { at: number; node: string }[];
		const starts = () => [...nodes.keys()].flatMap((node) => files(node)?.starts.get(vmid) ?? []);
		// A backup starts after the one before it has ended, and before it ends itself. Both times are from the same host.
		const exists = (rows: { at: number; node: string }[], index: number): boolean => {
			const { at, node } = rows[index]!;
			const list = files(node);
			if (!list || list.at < at + SLACK) return true;
			const before = rows[index + 1]?.at ?? created;
			return starts().some((start) => start > before && start <= at);
		};
		const newest = read(2);
		if (!newest[0]) return { lastSuccess: null, missing: false };
		if (exists(newest, 0)) return { lastSuccess: newest[0].at, missing: false };
		const all = read(-1);
		const index = all.findIndex((_, position) => exists(all, position));
		return { lastSuccess: all[index]?.at ?? null, missing: true };
	}

	function history(vmid: number): History {
		const created = createdAt(vmid);
		const newest = db.prepare(
			`SELECT at, ok, error FROM backup_results WHERE vmid = ? AND kind = ? AND at > ? ORDER BY at DESC LIMIT 1`
		);
		const find = (kind: 'backup' | 'snapshot'): Attempt | null => {
			const row = newest.get(vmid, kind, created) as
				| { at: number; ok: number; error: string | null }
				| undefined;
			return row ? { at: row.at, ok: row.ok === 1, error: row.error } : null;
		};
		return { backup: find('backup'), ...existing(vmid, created), snapshot: find('snapshot'), created };
	}

	return {
		/** Reads what is new, but never blocks a page for long. */
		async sync(online: string[]): Promise<void> {
			let timer: NodeJS.Timeout | undefined;
			const limit = new Promise((resolve) => (timer = setTimeout(resolve, PATIENCE_MS)));
			await Promise.race([Promise.all(online.map(refresh)), limit]);
			clearTimeout(timer);
		},
		info(guest: Pick<Guest, 'vmid' | 'node' | 'lock'>, nodeOnline: boolean, days: number, exempt: boolean): BackupInfo {
			const state = nodes.get(guest.node);
			return judge(history(guest.vmid), {
				days,
				exempt,
				complete: state !== undefined && state.doneUntil !== null,
				unreadable: !nodeOnline || state?.failed === true,
				running: guest.lock === 'backup',
				now: seconds()
			});
		},
		/** All backups of a guest since `since`, oldest first */
		recent(vmid: number, since: number): Attempt[] {
			const rows = db
				.prepare(`SELECT at, ok, error FROM backup_results WHERE vmid = ? AND kind = 'backup' AND at > ? ORDER BY at`)
				.all(vmid, Math.max(createdAt(vmid), since)) as { at: number; ok: number; error: string | null }[];
			return rows.map((row) => ({ ...row, ok: row.ok === 1 }));
		},
		/** How each guest went in these backup tasks, as far as their logs have been read */
		results(tasks: Pick<Task, 'upid' | 'type'>[]): TaskResults {
			const find = db.prepare(`SELECT vmid, ok, error FROM backup_results WHERE upid = ? AND kind = 'backup' ORDER BY vmid`);
			return Object.fromEntries(
				tasks
					.filter((task) => task.type === 'vzdump')
					.map(({ upid }) => {
						const rows = find.all(upid) as { vmid: number; ok: number; error: string | null }[];
						return [upid, rows.map((row) => ({ ...row, ok: row.ok === 1 }))];
					})
			);
		},
		/** All jobs since `since` that did not even get to the first guest */
		recentFailedJobs(since: number): FailedJob[] {
			const rows = db
				.prepare(`SELECT node, at, error FROM backup_tasks WHERE type = 'vzdump' AND bulk = 1 AND error IS NOT NULL AND at > ? ORDER BY at`)
				.all(since) as { node: string; at: number; error: string }[];
			return rows.map((row) => ({ ...row }));
		},
		/** Hosts whose latest job for several guests did not even get to the first one */
		failedJobs(names: string[]): FailedJob[] {
			const latest = db.prepare(
				`SELECT at, error FROM backup_tasks WHERE node = ? AND type = 'vzdump' AND bulk = 1 ORDER BY at DESC LIMIT 1`
			);
			return names.flatMap((node) => {
				const row = latest.get(node) as { at: number; error: string | null } | undefined;
				return row?.error ? [{ node, at: row.at, error: row.error }] : [];
			});
		},
		unreadable: (names: string[]): string[] => names.filter((name) => nodes.get(name)?.failed === true),
		clear() {
			nodes = new Map();
			db.exec('DELETE FROM backup_tasks');
		}
	};
}

export type Backups = ReturnType<typeof createBackups>;

const listNames = (services: Pick<Service, 'title'>[]): string => {
	const names = services.slice(0, 3).map((service) => service.title);
	const more = services.length - names.length;
	return listed(more > 0 ? [...names, t().general.more(more)] : names);
};

/** One message per kind of problem, so that a broken storage does not fill the start page. */
export function backupAttention(
	services: Pick<Service, 'vmid' | 'title'>[],
	infos: Record<number, BackupInfo>,
	failedJobs: FailedJob[]
): AttentionItem[] {
	const { backupJob, backupFailed, backupMissing } = t().messages;
	const items: AttentionItem[] = failedJobs.map(({ node }) => ({
		id: `backup-job-${node}`,
		tone: 'bad',
		title: backupJob.title(node),
		text: backupJob.text,
		target: { kind: 'backups' }
	}));
	const failed = services.filter((service) => infos[service.vmid]?.tone === 'bad');
	const missing = services.filter((service) => infos[service.vmid]?.tone === 'warn');
	const quiet = (affected: Pick<Service, 'vmid'>[]) => ({ kind: 'noBackup' as const, vmids: affected.map(({ vmid }) => vmid) });
	const [onlyFailed, onlyMissing] = [failed[0], missing[0]];
	if (failed.length === 1 && onlyFailed) {
		items.push({
			id: 'backup-failed',
			tone: 'bad',
			title: backupFailed.one(onlyFailed.title),
			text: infos[onlyFailed.vmid]!.lastSuccess === null ? backupFailed.noneBefore : backupFailed.goodBefore,
			target: { kind: 'service', vmid: onlyFailed.vmid },
			quiet: quiet(failed)
		});
	} else if (failed.length > 1) {
		items.push({
			id: 'backup-failed',
			tone: 'bad',
			title: backupFailed.many(failed.length),
			text: `${listNames(failed)}.`,
			target: { kind: 'backups' },
			quiet: quiet(failed)
		});
	}
	if (missing.length === 1 && onlyMissing) {
		const { lastSuccess, missing: gone } = infos[onlyMissing.vmid]!;
		const kind = lastSuccess !== null ? 'old' : gone ? 'gone' : 'none';
		items.push({
			id: 'backup-missing',
			tone: 'warn',
			title: backupMissing[kind](onlyMissing.title),
			text:
				lastSuccess === null
					? backupMissing[gone ? 'notOnStorage' : 'notInLogs']
					: backupMissing.age(Math.floor((Date.now() / 1000 - lastSuccess) / DAY)),
			target: { kind: 'service', vmid: onlyMissing.vmid },
			quiet: quiet(missing)
		});
	} else if (missing.length > 1) {
		items.push({
			id: 'backup-missing',
			tone: 'warn',
			title: backupMissing.many(missing.length),
			text: `${listNames(missing)}.`,
			target: { kind: 'backups' },
			quiet: quiet(missing)
		});
	}
	return items;
}
