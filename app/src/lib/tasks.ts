import { knownBackupReason } from './backups.ts';
import type { PowerAction, Task, TaskState } from './types.ts';

const names: Record<string, string> = {
	start: 'Start',
	stop: 'Harter Stopp',
	shutdown: 'Herunterfahren',
	reboot: 'Neustart',
	reset: 'Harter Neustart',
	suspend: 'Anhalten',
	resume: 'Fortsetzen',
	snapshot: 'Snapshot anlegen',
	delsnapshot: 'Snapshot löschen',
	rollback: 'Zurückrollen',
	migrate: 'Umzug auf anderen Host',
	create: 'Anlegen',
	restore: 'Wiederherstellen',
	destroy: 'Löschen',
	clone: 'Kopieren',
	template: 'In Vorlage umwandeln',
	move: 'Platte verschieben'
};
const special: Record<string, string> = {
	vzdump: 'Backup',
	aptupdate: 'Paketlisten aktualisieren',
	startall: 'Alle Dienste starten',
	stopall: 'Alle Dienste stoppen',
	migrateall: 'Alle Dienste umziehen',
	imgdel: 'Datei löschen',
	imgcopy: 'Datei kopieren',
	download: 'Download',
	srvreload: 'Systemdienst neu laden',
	srvrestart: 'Systemdienst neu starten',
	move_volume: 'Platte verschieben',
	resize: 'Platte vergrößern'
};

/** Opened consoles are listed as tasks too, but they are not work in progress. */
export const isConsole = (type: string) => /^(vncproxy|vncshell|termproxy|spiceproxy|spiceshell)$/.test(type);

export function taskName(type: string): string {
	const action = /^(?:vz|qm|ha)(.+)$/.exec(type)?.[1];
	return special[type] ?? (action && names[action]) ?? type;
}

export function powerActionOf(task: Task): PowerAction | null {
	const action = /^(?:vz|qm|ha)(start|stop|shutdown|reboot)$/.exec(task.type)?.[1];
	return (action as PowerAction | undefined) ?? null;
}

const reasons: [RegExp, string][] = [
	[/is locked|can't lock file/i, 'Der Dienst war gesperrt, weil gerade etwas anderes lief.'],
	[/snapshot feature is not available/i, 'Dieser Dienst kann keine Snapshots, zum Beispiel wegen eines eingebundenen Ordners.'],
	[/^startup for container .* failed|^start failed/i, 'Der Dienst ließ sich nicht starten.'],
	[/(powerdown|shutdown).*(failed|timeout)/i, 'Der Dienst ist nicht rechtzeitig heruntergefahren.'],
	[/interrupted by signal|aborted|unexpected status/i, 'Der Vorgang wurde abgebrochen.'],
	[/no space left|not enough (free )?space|out of space|disk quota/i, 'Der Speicher ist voll.'],
	[/^job errors$/i, 'Nicht jeder Dienst wurde gesichert.']
];

/** Why a task failed. Messages that are not known stay as Proxmox wrote them. */
export function taskReason(type: string, error: string | null): string {
	if (!error) return 'Proxmox nennt keinen Grund.';
	const known = reasons.find(([pattern]) => pattern.test(error))?.[1];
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
	for (const group of groups) group.sort((a, b) => a.node.localeCompare(b.node, 'de', { numeric: true }));
	return groups;
}

/** The worst one counts. */
export const groupState = (group: Task[]): TaskState =>
	(['running', 'failed', 'warnings'] as const).find((state) => group.some((task) => task.state === state)) ?? 'ok';

const locks: Record<string, string> = {
	backup: 'Gerade läuft ein Backup.',
	snapshot: 'Gerade wird ein Snapshot angelegt.',
	'snapshot-delete': 'Gerade wird ein Snapshot gelöscht.',
	rollback: 'Gerade wird zurückgerollt.',
	migrate: 'Der Dienst zieht gerade auf einen anderen Host um.',
	create: 'Der Dienst wird gerade angelegt.',
	clone: 'Der Dienst wird gerade kopiert.',
	disk: 'An der Platte wird gerade gearbeitet.'
};
export const lockText = (lock: string) => locks[lock] ?? `Proxmox hat den Dienst gesperrt (${lock}).`;
