import { locale, t, type Texts } from './i18n/index.ts';
import { knownBackupReason } from './backups.ts';
import type { PowerAction, Task, TaskState } from './types.ts';

/** Opened consoles are listed as tasks too, but they are not work in progress. */
export const isConsole = (type: string) => /^(vncproxy|vncshell|termproxy|spiceproxy|spiceshell)$/.test(type);

const lookUp = (texts: Record<string, string>, key: string | undefined) => (key !== undefined && Object.hasOwn(texts, key) ? texts[key] : undefined);
export function taskName(type: string): string {
	const { names, special } = t().tasks;
	return lookUp(special, type) ?? lookUp(names, /^(?:vz|qm|ha)(.+)$/.exec(type)?.[1]) ?? type;
}

export function powerActionOf(task: Task): PowerAction | null {
	const action = /^(?:vz|qm|ha)(start|stop|shutdown|reboot)$/.exec(task.type)?.[1];
	return (action as PowerAction | undefined) ?? null;
}

const reasons: [RegExp, (texts: Texts) => string][] = [
	[/is locked|can't lock file/i, ({ backups }) => backups.reasons.locked],
	[/snapshot feature is not available/i, ({ backups }) => backups.reasons.noSnapshot],
	[/^startup for container .* failed|^start failed/i, ({ tasks }) => tasks.reasons.noStart],
	[/(powerdown|shutdown).*(failed|timeout)/i, ({ tasks }) => tasks.reasons.noShutdown],
	[/interrupted by signal|aborted|unexpected status/i, ({ backups }) => backups.reasons.aborted],
	[/no space left|not enough (free )?space|out of space|disk quota/i, ({ backups }) => backups.reasons.full],
	[/^job errors$/i, ({ tasks }) => tasks.reasons.someBackups]
];

/** Why a task failed. Messages that are not known stay as Proxmox wrote them. */
export function taskReason(type: string, error: string | null): string {
	if (!error) return t().tasks.reasons.none;
	const known = reasons.find(([pattern]) => pattern.test(error))?.[1](t());
	return known ?? (type === 'vzdump' ? knownBackupReason(error) : null) ?? error;
}

/** Hosts begin a backup job of the cluster at the same moment. */
const SAME_JOB = 5 * 60;

/** One entry for each thing that was done: the backup job of all hosts is one, everything else stays alone. Newest first. */
export function groupTasks(tasks: Task[]): Task[][] {
	const groups: Task[][] = [];
	for (const task of tasks) {
		const isJob = (entry: Task) => entry.type === 'vzdump' && entry.vmid === null;
		const group = isJob(task)
			? groups.find((entries) => entries.every((entry) => isJob(entry) && entry.node !== task.node && Math.abs(entry.startedAt - task.startedAt) <= SAME_JOB))
			: undefined;
		if (group) group.push(task);
		else groups.push([task]);
	}
	for (const group of groups) group.sort((a, b) => a.node.localeCompare(b.node, locale(), { numeric: true }));
	return groups;
}

/** The worst one counts. */
export const groupState = (group: Task[]): TaskState =>
	(['running', 'failed', 'warnings'] as const).find((state) => group.some((task) => task.state === state)) ?? 'ok';

export function lockText(lock: string): string {
	const { locks, otherLock } = t().messages;
	return Object.hasOwn(locks, lock) ? locks[lock as keyof typeof locks] : otherLock(lock);
}
