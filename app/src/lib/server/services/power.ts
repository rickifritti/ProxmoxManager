import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { t } from '../../i18n/index.ts';
import { keep, show, type Kept } from '../../i18n/kept.ts';
import { availableActions } from '../../power.ts';
import { lockText } from '../../tasks.ts';
import type { Guest, Operation, PowerAction, Problem } from '../../types.ts';
import { ProxmoxError, toProblem, type ProxmoxSource } from '../proxmox/source.ts';

const KEEP_MS = 10 * 60_000;
const TASK_LIMIT_MS = 15 * 60_000;
const STATUS_LIMIT_MS = 90_000;
/** The overview of Proxmox lags behind by up to ten seconds. */
const FRESH_MS = 30_000;

/** The message is for the user, in the language of right now. `kept` is for places that show it later. */
export class Refused extends Error {
	readonly kept: Kept;
	constructor(message: Kept) {
		super(show(message));
		this.kept = message;
	}
}

/** Why an action failed, in plain words, and what could help. */
export function explainFailure(
	action: PowerAction,
	error: unknown
): { problem: Problem; offer: PowerAction | null } {
	const detail = error instanceof Error ? error.message : String(error);
	const text = t().messages.power;
	const as = ({ title, hint }: Pick<Problem, 'title' | 'hint'>, offer: PowerAction | null = null) => ({
		problem: { title, hint, detail },
		offer
	});
	const lock = /is locked \(([\w-]+)\)/.exec(detail)?.[1];
	if (lock) return as({ title: text.locked.title, hint: text.locked.hint(lockText(lock)) });
	if (/did not stop|powerdown failed/.test(detail) && action !== 'stop') return as(text.noShutdown, 'stop');
	if (/already running|not running/.test(detail)) return as(text.changed);
	if (/no quorum/i.test(detail)) return as(text.quorum);
	if (/cannot allocate memory|not enough memory/i.test(detail)) return as(text.memory, action);
	if (error instanceof ProxmoxError && error.kind !== 'other') {
		if (error.kind === 'forbidden') return as(text.forbidden);
		const problem = toProblem(error);
		return { problem: error.sent ? { ...problem, hint: text.maybeSent } : problem, offer: null };
	}
	return action === 'stop' || action === 'shutdown' ? as(text.noStop) : as(text.noStart, 'start');
}

export interface PowerDeps {
	source: ProxmoxSource;
	db: DatabaseSync;
	ownVmid: number | null;
	/** Called whenever remembered data is out of date */
	onChange: () => void;
	pollMs?: number;
}

/** Runs power actions and follows them on the server, so closing the browser changes nothing. */
export function createPower({ source, db, ownVmid, onChange, pollMs = 1000 }: PowerDeps) {
	let operations: Operation[] = [];
	/** Explained only when someone looks, because each device can have its own language. */
	const failures = new WeakMap<Operation, unknown>();
	/** Guests whose update or rollback is just being ordered */
	const reserved = new Set<number>();
	const sleep = () => new Promise((resolve) => setTimeout(resolve, pollMs));

	const active = (vmid: number) =>
		operations.filter((op) => op.vmid === vmid && op.state === 'running').at(-1) ?? null;

	function setTurnedOff(vmid: number, off: boolean) {
		if (off) db.prepare('INSERT OR REPLACE INTO turned_off (vmid, at) VALUES (?, ?)').run(vmid, Date.now());
		else db.prepare('DELETE FROM turned_off WHERE vmid = ?').run(vmid);
	}

	/** Short interruptions must not turn a running action into a failed one. */
	async function patiently<T>(read: () => Promise<T>, until: number): Promise<T> {
		for (;;) {
			try {
				return await read();
			} catch (error) {
				if (Date.now() > until) throw error;
				await sleep();
			}
		}
	}

	async function step(guest: Guest, action: PowerAction) {
		const upid = await source.power(guest, action);
		onChange();
		const taskLimit = Date.now() + TASK_LIMIT_MS;
		for (;;) {
			const { state, result } = await patiently(() => source.task(guest.node, upid), taskLimit);
			if (state === 'failed') throw new ProxmoxError('other', result ?? 'Task ended without a result');
			if (state !== 'running') break;
			if (Date.now() > taskLimit) throw new ProxmoxError('timeout', 'Task still running after 15 minutes', true);
			await sleep();
		}
		// With high availability the task only records the wish. So look at the guest itself.
		const wanted = action === 'start' || action === 'reboot' ? 'running' : 'stopped';
		const statusLimit = Date.now() + STATUS_LIMIT_MS;
		while ((await patiently(() => source.status(guest), statusLimit)).status !== wanted) {
			if (Date.now() > statusLimit) {
				throw new ProxmoxError('other', wanted === 'stopped' ? 'guest did not stop' : 'guest did not start');
			}
			await sleep();
		}
	}

	async function follow(operation: Operation, guest: Guest) {
		const { action } = operation;
		try {
			if (action === 'reboot' && guest.type === 'lxc') {
				// Proxmox itself kills a container that takes longer than 60 seconds to
				// reboot. A hard stop needs a confirmation, so do it in two steps instead.
				await step(guest, 'shutdown');
				await step(guest, 'start');
			} else {
				await step(guest, action);
			}
			operation.state = 'done';
		} catch (error) {
			// The hard stop that replaced this shutdown reports the result.
			const replaced = operations.some((op) => op.vmid === guest.vmid && op.action === 'stop' && op !== operation && op.state !== 'failed');
			if (action === 'shutdown' && replaced) {
				operations = operations.filter((op) => op !== operation);
			} else {
				operation.state = 'failed';
				failures.set(operation, error);
				if (!replaced) setTurnedOff(guest.vmid, false);
			}
		}
		operation.endedAt = Date.now();
		onChange();
	}

	return {
		/** Starts an action. `guest` has to be current. Throws Refused if it is not allowed. */
		run(guest: Guest, action: PowerAction, nodeOnline: boolean): Operation {
			if (guest.vmid === ownVmid) {
				throw new Refused(t().services.refused.own);
			}
			if (reserved.has(guest.vmid)) throw new Refused(t().services.refused.updating);
			const busy = active(guest.vmid)?.action ?? null;
			if (!availableActions({ status: guest.status, isOwn: false, nodeOnline, busy }).includes(action)) {
				throw new Refused(
					busy ? t().services.refused.busy : t().services.refused.state
				);
			}
			const operation: Operation = {
				id: randomUUID(),
				vmid: guest.vmid,
				action,
				state: 'running',
				endedAt: null,
				problem: null,
				offer: null
			};
			// Older results for this guest are no longer of interest.
			operations = [
				...operations.filter((op) => op.vmid !== guest.vmid || op.state === 'running'),
				operation
			];
			setTurnedOff(guest.vmid, action === 'shutdown' || action === 'stop');
			void follow(operation, guest);
			return operation;
		},
		/**
		 * Keeps power actions away while an update is ordered. Until the helper has it, nobody
		 * else would know about it. Throws Refused if something else is going on.
		 */
		async reserve<T>(vmid: number, work: () => Promise<T>): Promise<T> {
			if (active(vmid)) throw new Refused(keep((texts) => texts.updates.refused.otherAction));
			if (reserved.has(vmid)) throw new Refused(keep((texts) => texts.updates.refused.alreadyUpdating));
			reserved.add(vmid);
			try {
				return await work();
			} finally {
				reserved.delete(vmid);
			}
		},
		list(): Operation[] {
			const oldest = Date.now() - KEEP_MS;
			operations = operations.filter((op) => op.endedAt === null || op.endedAt > oldest);
			return operations.map((op) => ({ ...op, ...(op.state === 'failed' ? explainFailure(op.action, failures.get(op)) : {}) }));
		},
		dismiss(id: string) {
			operations = operations.filter((op) => op.id !== id || op.state === 'running');
		},
		clear() {
			operations = [];
			db.exec('DELETE FROM turned_off');
		},
		active,
		/** Guests whose status in the overview may still be old */
		recentlyChanged: (): Set<number> =>
			new Set(
				operations
					.filter((op) => op.endedAt === null || op.endedAt > Date.now() - FRESH_MS)
					.map((op) => op.vmid)
			),
		/** Guests the user switched off in this app. Forgotten as soon as they run again. */
		turnedOff(guests: Guest[]): Set<number> {
			const rows = db.prepare('SELECT vmid FROM turned_off').all() as { vmid: number }[];
			const off = new Set(rows.map((row) => row.vmid));
			for (const guest of guests) {
				if (guest.status === 'running' && off.has(guest.vmid) && !active(guest.vmid)) {
					setTurnedOff(guest.vmid, false);
					off.delete(guest.vmid);
				}
			}
			return off;
		}
	};
}

export type Power = ReturnType<typeof createPower>;
