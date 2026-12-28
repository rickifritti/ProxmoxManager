import { pluralOf } from '../plural.ts';

const plural = pluralOf('de');

export default {
	title: 'Backups',
	status: 'Stand',
	headline: {
		troubled: (count: number) => plural(count, { one: 'Ein Dienst mit Problemen', other: `${count} Dienste mit Problemen` }),
		jobFailed: 'Der letzte Backup-Auftrag ist gescheitert',
		nothing: 'Keine Dienste zu sichern',
		unclear: (count: number) => plural(count, { one: 'Bei einem Dienst ist es unbekannt', other: `Bei ${count} Diensten ist es unbekannt` }),
		good: 'Alles gesichert'
	},
	newest: (moment: string) => `Letztes Backup ${moment}`,
	job: {
		title: (host: string) => `Der Backup-Auftrag auf ${host} ist gescheitert`,
		/** `reason` is a whole sentence */
		text: (moment: string, reason: string) => `${moment}: ${reason} Es wurde kein Dienst gesichert.`
	},
	unreadable: (hosts: string) => `Gerade nicht lesbar: die Protokolle von ${hosts}. Die Angaben dazu können veraltet sein.`,
	groups: { troubled: 'Mit Problemen', unclear: 'Unbekannt', good: 'Gesichert', exempt: 'Ohne Backup gewollt' },
	lastDays: (days: number) => `Letzte ${days} Tage`,
	running: 'läuft gerade',
	lastTry: (moment: string) => `Letzter Versuch: ${moment}`,
	/** Follows the one above */
	workedBefore: (moment: string) => `zuletzt geklappt: ${moment}`,
	lastBackup: (moment: string) => `Letztes Backup: ${moment}`,
	legend: { label: 'Ein Strich pro Tag, rechts ist heute:', ok: 'geklappt', failed: 'fehlgeschlagen', none: 'kein Backup gefunden' },
	knows: {
		title: 'Was die Ampel weiß und was nicht',
		/** With a link in the middle */
		limit: {
			before: (days: number) => `Gelb wird sie nach ${plural(days, { one: 'einem Tag', other: `${days} Tagen` })} ohne Backup. Die Zahl änderst du in den `,
			link: 'Einstellungen',
			after: '.'
		},
		lines: [
			'Ob eine Backup-Datei später gelöscht wurde, weiß sie nicht. Die Dateien selbst darf die App mit ihren Rechten nicht sehen.',
			'Was länger als 90 Tage vor der ersten Nutzung war, fehlt. Proxmox hebt alte Protokolle nicht ewig auf.',
			'Ein Snapshot macht sie nicht grün. Er liegt auf derselben Platte wie der Dienst und geht mit ihr verloren.'
		]
	},
	/** The state of one service */
	states: {
		exempt: 'Ohne Backup gewollt',
		failed: 'Fehlgeschlagen',
		unknown: 'Unbekannt',
		none: 'Kein Backup',
		checking: 'Wird geprüft',
		old: 'Zu alt',
		good: 'Gesichert'
	},
	about: {
		failed: (moment: string) => `Letzter Versuch: ${moment}, fehlgeschlagen`,
		good: (moment: string) => `Letztes Backup: ${moment}, erfolgreich`,
		/** Follows the one above in brackets */
		ago: (duration: string) => `vor ${duration}`,
		exempt: 'Wird nicht gemeldet, weil du es so eingestellt hast.',
		unreadable: 'Der Host gibt seine Protokolle gerade nicht heraus.',
		reading: 'Die App liest gerade die Protokolle.',
		none: 'Noch kein Backup gefunden'
	},
	/** Why a backup did not work */
	reasons: {
		noSnapshot: 'Dieser Dienst kann keine Snapshots, zum Beispiel wegen eines eingebundenen Ordners.',
		aborted: 'Der Vorgang wurde abgebrochen.',
		full: 'Der Speicher ist voll.',
		locked: 'Der Dienst war gesperrt, weil gerade etwas anderes lief.',
		storage: 'Der Speicher für Backups war nicht erreichbar.',
		other: 'Proxmox hat einen Fehler gemeldet.'
	},
	/** The row of small bars */
	days: {
		summary: (days: number, good: number, failed: number, unsure: boolean) =>
			`Letzte ${days} Tage: an ${good} geklappt, an ${failed} fehlgeschlagen${unsure ? ', der Rest ist gerade unbekannt' : ''}`,
		unknown: 'gerade unbekannt'
	},
	timeline: {
		label: 'Verlauf',
		from: 'vor 2 Wochen',
		today: 'heute',
		allGood: (count: number) => plural(count, { one: 'geklappt', other: `alle ${count} geklappt` }),
		good: (count: number) => `${count} geklappt`,
		failed: (count: number) => `${count} fehlgeschlagen`,
		jobFailed: 'Auftrag gescheitert',
		job: (host: string) => `Der Auftrag auf ${host} ist gescheitert.`,
		names: (names: string, more: number) => `${names} und ${more} weitere`,
		withoutToday: (services: string) => `Heute noch ohne Backup: ${services}`,
		without: (services: string) => `Ohne Backup an dem Tag: ${services}`,
		unsure: (services: string) => `Gerade unbekannt: ${services}`
	},
	/** On the page of one service */
	service: {
		running: 'Gerade läuft ein Backup.',
		noneBefore: 'Ein älteres Backup, das geklappt hat, hat die App nicht gefunden.',
		workedBefore: (moment: string) => `Zuletzt geklappt: ${moment}`,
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
		hint: (days: number) => `Tippe einen an, um den Stand vor dem Update zurückzuholen. Die App löscht ihn nach ${plural(days, { one: 'einem Tag', other: `${days} Tagen` })}.`,
		change: 'Ändern'
	}
};
