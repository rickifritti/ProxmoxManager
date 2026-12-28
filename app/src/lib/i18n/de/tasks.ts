import { pluralOf } from '../plural.ts';

const plural = pluralOf('de');

export default {
	title: 'Aufgaben',
	status: 'Stand',
	running: (count: number) => plural(count, { one: 'Eine Aufgabe läuft gerade', other: `${count} Aufgaben laufen gerade` }),
	idle: 'Keine laufenden Aufgaben',
	failedToday: (count: number) => `${plural(count, { one: 'Eine Aufgabe ist', other: `${count} Aufgaben sind` })} in den letzten 24 Stunden fehlgeschlagen`,
	latest: (task: string, moment: string) => `Zuletzt: ${task}, ${moment}`,
	showFailed: 'Fehler ansehen',
	recent: 'Zuletzt',
	filterLabel: 'Aufgaben filtern',
	filters: { all: 'Alle', failed: 'Fehlgeschlagen', backups: 'Backups' },
	empty: { all: 'Noch keine Aufgaben.', failed: 'Zuletzt ist nichts fehlgeschlagen.', backups: 'Zuletzt lief kein Backup.' },
	states: { running: 'Läuft', ok: 'Fertig', warnings: 'Fertig mit Hinweisen', failed: 'Fehlgeschlagen' },
	/** What did not work, or why */
	failed: (what: string) => `Fehlgeschlagen: ${what}`,
	since: (span: string) => `seit ${span}`,
	fromProxmox: (message: string) => `Meldung von Proxmox: ${message}`,
	log: 'Protokoll',
	logOf: (host: string) => `Protokoll von ${host}`,
	openService: (service: string) => `${service} öffnen`,
	logEmpty: 'Das Protokoll ist leer.',
	logFailed: 'Das Protokoll ist gerade nicht abrufbar.',
	logLoading: 'Protokoll wird geladen …',
	gone: 'Diese Aufgabe gibt es nicht mehr.',
	/** The kinds of tasks, by the names Proxmox gives them */
	names: {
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
	},
	special: {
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
	},
	/** Why a task failed. More of them are in the texts for backups. */
	reasons: {
		none: 'Proxmox nennt keinen Grund.',
		noStart: 'Der Dienst ließ sich nicht starten.',
		noShutdown: 'Der Dienst ist nicht rechtzeitig heruntergefahren.',
		someBackups: 'Nicht jeder Dienst wurde gesichert.'
	}
};
