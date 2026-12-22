import type { PowerAction, Task } from './types.ts';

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
