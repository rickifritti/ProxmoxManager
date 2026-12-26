import { randomBytes, randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { BackupChoice, BulkItem, BulkItemState, BulkRun, Guest, JobStep, OnError, UpdateKind } from '../../types.ts';
import { inner, keep, keepProblem, show, showProblem, type Kept, type KeptProblem } from '../../i18n/kept.ts';
import { HelperError } from '../helper/source.ts';
import { keptProblem, ProxmoxError } from '../proxmox/source.ts';
import { skipVersion } from '../db/settings.ts';
import { helperProblem, wasUndone } from './job-text.ts';
import { Refused } from './power.ts';
import type { KeptJob, UpdateOptions, Updates } from './updates.ts';

/** How long a host may stay silent before the queue decides without it */
const PATIENCE_MS = 60_000;

export interface BulkTarget {
	guest: Guest;
	/** A power action is running, so the update has to wait */
	busy: boolean;
	options: Omit<UpdateOptions, 'choice' | 'kind'>;
}

export interface BulkDeps {
	db: DatabaseSync;
	updates: Pick<Updates, 'prepare' | 'send' | 'fetchJobs'>;
	/** The current state of a container. Throws Refused if it cannot be updated. */
	lookup: (vmid: number) => Promise<BulkTarget>;
	patienceMs?: number;
	onEnd?: (run: KeptRun) => void;
}

/** As it is remembered. It gets its language when someone looks at it. */
export type KeptItem = Omit<BulkItem, 'problem'> & { problem: KeptProblem | null };
export type KeptRun = Omit<BulkRun, 'items' | 'note'> & { items: KeptItem[]; note: Kept | null };
export const showRun = (run: KeptRun): BulkRun => ({
	...run,
	note: run.note && show(run.note),
	items: run.items.map((item) => ({ ...item, problem: item.problem && showProblem(item.problem) }))
});

/** "sending": the order may or may not have arrived. Looks like "running" from outside. */
type StoredState = BulkItemState | 'sending';

interface RunRow {
	id: string;
	on_error: OnError;
	cancelled: number;
	started_at: number;
	ended_at: number | null;
	schedule_id: string | null;
	kind: UpdateKind;
	auto_rollback: number;
}
interface ItemRow {
	run_id: string;
	position: number;
	vmid: number;
	title: string;
	backup: BackupChoice;
	ref: string;
	node: string | null;
	state: StoredState;
	result: string | null;
	target: string | null;
}
type ItemResult = Pick<KeptItem, 'problem' | 'change' | 'rebootRequired' | 'packages' | 'restarted'>;

const now = () => Math.floor(Date.now() / 1000);

/** Nothing has changed in the container if the job ended while it was still checking. */
const resultState = (job: KeptJob): BulkItemState =>
	job.error === 'rolled_back' ? 'rolled_back' : job.state === 'failed' && job.step === 'check' ? 'skipped' : (job.state as BulkItemState);

/**
 * Updates several containers, one at a time in the whole cluster. The queue is
 * in the database and every order has its own mark, so a restart of the app
 * neither loses the queue nor starts an update twice.
 */
export function createBulk({ db, updates, lookup, patienceMs = PATIENCE_MS, onEnd }: BulkDeps) {
	let note: Kept | null = null;
	/** Where the current container is. Not stored, because the helper says it again a second later. */
	let progress: { ref: string; step: JobStep } | null = null;
	/** Since when the current container cannot be followed or started */
	let stuckSince: number | null = null;

	const activeRun = () => db.prepare('SELECT * FROM bulk_runs WHERE ended_at IS NULL').get() as RunRow | undefined;
	const itemsOf = (run: string) =>
		db.prepare('SELECT * FROM bulk_items WHERE run_id = ? ORDER BY position').all(run) as unknown as ItemRow[];

	function wait(problem: KeptProblem): boolean {
		stuckSince ??= Date.now();
		note = keep((texts) => texts.updates.queue.waitingFor(inner(problem.title)));
		return Date.now() - stuckSince < patienceMs;
	}
	function moving() {
		note = null;
		stuckSince = null;
	}
	/** Only changes an item that is still in the expected state. */
	function change(item: ItemRow, state: StoredState, node = item.node): boolean {
		return (
			db
				.prepare('UPDATE bulk_items SET state = ?, node = ? WHERE run_id = ? AND position = ? AND state = ?')
				.run(state, node, item.run_id, item.position, item.state).changes === 1
		);
	}
	function end(item: ItemRow, state: BulkItemState, result: Partial<ItemResult>) {
		moving();
		if (change(item, state)) {
			db.prepare('UPDATE bulk_items SET result = ? WHERE run_id = ? AND position = ?').run(
				JSON.stringify({ problem: null, change: null, rebootRequired: false, ...result }),
				item.run_id,
				item.position
			);
		}
	}
	const skip = (item: ItemRow, problem: KeptProblem) => end(item, 'skipped', { problem });

	function finish(run: RunRow, items: ItemRow[]) {
		const problem = run.cancelled
			? keepProblem((texts) => texts.updates.queue.cancelled, keep((texts) => texts.updates.queue.cancelledDetail))
			: keepProblem((texts) => texts.updates.queue.stopped, keep((texts) => texts.updates.queue.stoppedDetail));
		for (const item of items) if (item.state === 'waiting') skip(item, problem);
		db.prepare('UPDATE bulk_runs SET ended_at = ? WHERE id = ?').run(now(), run.id);
		moving();
		const ended = latest();
		if (ended) onEnd?.(ended);
	}

	/** Looks after the container whose order has been sent. */
	async function follow(run: RunRow, item: ItemRow) {
		let jobs: KeptJob[];
		try {
			jobs = await updates.fetchJobs(item.node!);
		} catch (error) {
			const problem = helperProblem(error);
			// Nobody knows whether the update is still running. So nothing else starts, unless the user gives up.
			if (!wait(problem) && run.cancelled) {
				end(item, 'interrupted', { problem: keepProblem((texts) => texts.updates.queue.lost, problem.detail) });
			}
			return;
		}
		moving();
		const job = jobs.find((entry) => entry.ref === item.ref);
		if (!job) {
			// The order never arrived, so it is safe to send it again.
			if (item.state === 'sending') change(item, 'waiting');
			else end(item, 'interrupted', { problem: helperProblem(new HelperError('refused', 'No such job', 'unknown_job')) });
		} else if (job.state === 'running') {
			progress = { ref: item.ref, step: job.step };
			if (item.state === 'sending') change(item, 'running');
		} else {
			// Otherwise the schedule would break the service again the next night.
			if (item.target && wasUndone(job)) skipVersion(db, item.vmid, item.target);
			const first = wasUndone(job) ? undefined : job.changes[0];
			end(item, resultState(job), {
				problem: job.problem,
				change: first ? { from: first.from, to: first.to } : null,
				rebootRequired: job.rebootRequired,
				...(run.kind === 'os' ? { packages: job.packages, restarted: job.restarted } : {})
			});
		}
	}

	async function begin(run: RunRow, item: ItemRow) {
		let sent = false;
		let undoes = false;
		try {
			const { guest, busy, options } = await lookup(item.vmid);
			const jobs = await updates.fetchJobs(guest.node);
			if (busy || jobs.some((job) => job.state === 'running')) {
				stuckSince = null;
				note = keep((texts) => texts.updates.queue.hostBusy(guest.node));
				return;
			}
			const order = updates.prepare(guest, { ...options, kind: run.kind, choice: item.backup, autoRollback: run.auto_rollback === 1 });
			undoes = order.autoRollback ?? false;
			// Written down first. After a crash the helper is asked whether the order arrived.
			const stillWanted = activeRun();
			if (stillWanted?.id !== item.run_id || stillWanted.cancelled || !change(item, 'sending', guest.node)) return;
			item = { ...item, state: 'sending', node: guest.node };
			sent = true;
			await updates.send(guest.node, { ...order, ref: item.ref });
			moving();
			change(item, 'running');
		} catch (error) {
			if (error instanceof Refused) return skip(item, { title: keep((texts) => texts.updates.queue.notPossible), hint: error.kept, detail: error.kept });
			if (error instanceof HelperError) {
				if (error.sent) return; // It may have arrived. The next step finds out.
				if (error.code === 'busy') {
					change(item, 'waiting');
					return;
				}
				// A helper from before v0.5.0 does not know the automatic rollback. Updating without it would break a promise.
				const problem = helperProblem(undoes && error.code === 'invalid' ? new HelperError('refused', error.message, 'outdated') : error);
				// A short interruption must not cost a container its update.
				if (error.kind === 'unreachable' && wait(problem)) {
					if (sent) change(item, 'waiting');
					return;
				}
				return skip(item, problem);
			}
			if (!(error instanceof ProxmoxError)) console.error(error);
			const problem = error instanceof ProxmoxError ? keptProblem(error) : helperProblem(error);
			if (!sent && !wait(problem)) skip(item, problem);
		}
	}

	/** The current run, or the last one until the user has put it away */
	function latest(): KeptRun | null {
		const run = db.prepare('SELECT * FROM bulk_runs WHERE dismissed = 0').get() as RunRow | undefined;
		if (!run) return null;
		return {
			id: run.id,
			kind: run.kind,
			onError: run.on_error,
			schedule: run.schedule_id,
			cancelled: run.cancelled === 1,
			startedAt: run.started_at,
			endedAt: run.ended_at,
			note: run.ended_at === null ? note : null,
			items: itemsOf(run.id).map(({ vmid, title, backup, ref, state, result }) => ({
				vmid,
				title,
				backup,
				state: state === 'sending' ? 'running' : state,
				...(state === 'running' && progress?.ref === ref ? { step: progress.step } : {}),
				...(result ? (JSON.parse(result) as ItemResult) : { problem: null, change: null, rebootRequired: false })
			}))
		};
	}

	return {
		/** Puts a new run into the queue. Everything has to be checked before. Throws Refused. */
		start(
			picks: { vmid: number; title: string; choice: BackupChoice; target?: string | null }[],
			onError: OnError,
			schedule: string | null = null,
			kind: UpdateKind = 'app',
			autoRollback = false
		): void {
			if (activeRun()) throw new Refused(keep((texts) => texts.updates.refused.alreadyActive));
			const id = randomUUID();
			db.exec('BEGIN');
			try {
				// Only the latest run is ever shown. Logs stay with the helper.
				db.exec('DELETE FROM bulk_runs');
				db.prepare('INSERT INTO bulk_runs (id, on_error, started_at, schedule_id, kind, auto_rollback) VALUES (?, ?, ?, ?, ?, ?)').run(id, onError, now(), schedule, kind, autoRollback ? 1 : 0);
				const insert = db.prepare('INSERT INTO bulk_items (run_id, position, vmid, title, backup, ref, target) VALUES (?, ?, ?, ?, ?, ?, ?)');
				picks.forEach(({ vmid, title, choice, target = null }, position) =>
					insert.run(id, position, vmid, title, choice, randomBytes(8).toString('hex'), target)
				);
				db.exec('COMMIT');
			} catch (error) {
				db.exec('ROLLBACK');
				throw error;
			}
			moving();
		},
		/** Does the next small thing. Returns false if there is nothing to do. */
		async step(): Promise<boolean> {
			const run = activeRun();
			if (!run) return false;
			const items = itemsOf(run.id);
			const current = items.find((item) => item.state === 'sending' || item.state === 'running');
			if (current) {
				await follow(run, current);
				return true;
			}
			const failed = items.some((item) => ['failed', 'interrupted', 'rolled_back'].includes(item.state));
			const next = items.find((item) => item.state === 'waiting');
			if (!next || run.cancelled || (failed && run.on_error === 'stop')) finish(run, items);
			else await begin(run, next);
			return true;
		},
		/** The current container is finished first. */
		cancel() {
			db.exec('UPDATE bulk_runs SET cancelled = 1 WHERE ended_at IS NULL');
		},
		dismiss() {
			db.exec('UPDATE bulk_runs SET dismissed = 1 WHERE ended_at IS NOT NULL');
		},
		isActive: () => activeRun() !== undefined,
		latest(): BulkRun | null {
			const run = latest();
			return run && showRun(run);
		},
		clear() {
			db.exec('DELETE FROM bulk_runs');
			moving();
		}
	};
}

export type Bulk = ReturnType<typeof createBulk>;
