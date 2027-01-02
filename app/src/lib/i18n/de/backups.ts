import { pluralOf } from '../plural.ts';

const plural = pluralOf('de');

export default {
	title: 'Backups',
	status: 'Stand',
	headline: {
		troubled: (count: number) => plural(count, { one: 'Ein Dienst mit Problemen', other: `${count} Dienste mit Problemen` }),
		jobFailed: 'Der letzte Backup-Auftrag ist gescheitert',
		nothing: 'Keine Dienste zu sichern',
		new: (count: number) => plural(count, { one: 'Ein neuer Dienst, noch ohne Backup', other: `${count} neue Dienste, noch ohne Backup` }),
		unclear: (count: number) => plural(count, { one: 'Ein Dienst mit unbekanntem Stand', other: `${count} Dienste mit unbekanntem Stand` }),
		good: 'Alles gesichert'
	},
	newest: (moment: string) => `Letztes Backup ${moment}`,
	job: {
		title: (host: string) => `Der Backup-Auftrag auf ${host} ist gescheitert`,
		/** `reason` is a whole sentence */
		text: (moment: string, reason: string) => `${moment}: ${reason} Es wurde kein Dienst gesichert.`
	},
	unreadable: (hosts: string) => `Gerade nicht lesbar: die Protokolle von ${hosts}. Die Angaben dazu können veraltet sein.`,
	groups: { troubled: 'Mit Problemen', unclear: 'Unbekannt', new: 'Neu angelegt', good: 'Gesichert', exempt: 'Bewusst ohne Backup' },
	lastDays: (days: number) => `Letzte ${days} Tage`,
	running: 'läuft gerade',
	lastTry: (moment: string) => `Letzter Versuch: ${moment}`,
	/** Follows the one above */
	workedBefore: (moment: string) => `zuletzt erfolgreich: ${moment}`,
	lastBackup: (moment: string) => `Letztes Backup: ${moment}`,
	legend: { label: 'Ein Strich pro Tag, rechts ist heute:', ok: 'erfolgreich', failed: 'fehlgeschlagen', none: 'kein Backup gefunden' },
	knows: {
		title: 'Was die Ampel anzeigt und was nicht',
		/** With a link in the middle */
		limit: {
			before: (days: number) => `Gelb wird sie nach ${plural(days, { one: 'einem Tag', other: `${days} Tagen` })} ohne Backup. Die Zahl änderst du in den `,
			link: 'Einstellungen',
			after: '.'
		},
		lines: [
			'Ein neuer Container oder eine neue VM wird in den ersten 24 Stunden nicht gemeldet, nur weil das erste Backup noch fehlt. Das gilt nicht für Klone und wiederhergestellte Backups.',
			'Ob die Backup-Dateien noch da sind, prüft der Update Agent etwa jede halbe Stunde. Ohne aktuellen Agent, oder wenn ein Speicher nicht erreichbar ist, zählen nur die Protokolle.',
			'Ob sich ein Backup wiederherstellen lässt, prüft die App nicht.',
			'Backups, die mehr als 90 Tage vor der ersten Nutzung liegen, fehlen. Proxmox bewahrt alte Protokolle nur begrenzt auf.',
			'Ein Snapshot zählt nicht als Backup. Er liegt auf derselben Platte wie der Dienst und geht mit ihr verloren.'
		]
	},
	/** The state of one service */
	states: {
		exempt: 'Bewusst ohne Backup',
		failed: 'Fehlgeschlagen',
		unknown: 'Unbekannt',
		none: 'Kein Backup',
		gone: 'Datei fehlt',
		new: 'Neu angelegt',
		checking: 'Wird geprüft',
		old: 'Zu alt',
		good: 'Gesichert'
	},
	about: {
		failed: (moment: string) => `Letzter Versuch: ${moment}, fehlgeschlagen`,
		good: (moment: string) => `Letztes Backup: ${moment}, erfolgreich`,
		/** Follows the one above in brackets */
		ago: (duration: string) => `vor ${duration}`,
		gone: (moment: string) => `Letztes Backup: ${moment}, aber die Datei ist nicht mehr da`,
		new: (moment: string) => `Noch kein Backup. Die App meldet das erst ab ${moment}.`,
		exempt: 'Wird nicht gemeldet, weil du es so eingestellt hast.',
		unreadable: 'Die Protokolle des Hosts sind gerade nicht lesbar.',
		reading: 'Die App liest gerade die Protokolle.',
		none: 'Noch kein Backup gefunden'
	},
	/** Why a backup did not work */
	reasons: {
		noSnapshot: 'Von diesem Dienst sind keine Snapshots möglich, zum Beispiel wegen eines eingebundenen Ordners.',
		aborted: 'Der Vorgang wurde abgebrochen.',
		full: 'Der Speicher ist voll.',
		locked: 'Der Dienst war gesperrt, weil gerade etwas anderes lief.',
		storage: 'Der Speicher für Backups war nicht erreichbar.',
		other: 'Proxmox hat einen Fehler gemeldet.'
	},
	/** The row of small bars */
	days: {
		summary: (days: number, good: number, failed: number, unsure: boolean) =>
			`Letzte ${days} Tage: an ${good} erfolgreich, an ${failed} fehlgeschlagen${unsure ? ', der Rest ist gerade unbekannt' : ''}`,
		unknown: 'gerade unbekannt'
	},
	timeline: {
		label: 'Verlauf',
		from: 'vor 2 Wochen',
		today: 'heute',
		allGood: (count: number) => plural(count, { one: 'erfolgreich', other: `alle ${count} erfolgreich` }),
		good: (count: number) => `${count} erfolgreich`,
		failed: (count: number) => `${count} fehlgeschlagen`,
		jobFailed: 'Auftrag gescheitert',
		job: (host: string) => `Der Auftrag auf ${host} ist gescheitert.`,
		names: (names: string, more: number) => `${names} und ${more} weitere`,
		withoutToday: (services: string) => `Heute noch ohne Backup: ${services}`,
		without: (services: string) => `Ohne Backup an diesem Tag: ${services}`,
		unsure: (services: string) => `Gerade unbekannt: ${services}`
	},
	/** On the page of one service */
	service: {
		running: 'Gerade läuft ein Backup.',
		noneBefore: 'Die App hat kein älteres erfolgreiches Backup gefunden.',
		workedBefore: (moment: string) => `Zuletzt erfolgreich: ${moment}`,
		snapshot: (moment: string) => `Letzter Snapshot: ${moment}`,
		timeUnknown: 'Zeit unbekannt',
		noSnapshot: 'Kein Snapshot vorhanden',
		snapshotsUnknown: 'Ob es Snapshots gibt, ist gerade unbekannt.',
		/** `reason` is a whole sentence */
		snapshotFailed: (moment: string, reason: string) => `Der letzte Versuch ist fehlgeschlagen (${moment}). ${reason}`
	},
	snapshots: {
		title: 'Snapshots von Updates',
		before: { app: 'vor dem App-Update', os: 'vor dem OS-Update' },
		deletedFrom: (moment: string) => `Wird ab ${moment} gelöscht`,
		hint: (days: number) => `Wähle einen aus, um den Stand vor dem Update wiederherzustellen. Die App löscht ihn nach ${plural(days, { one: 'einem Tag', other: `${days} Tagen` })}.`,
		change: 'Ändern'
	}
};
