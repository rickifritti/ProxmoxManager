import { pluralOf } from '../plural.ts';

const plural = pluralOf('de');
const weekdays = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

export default {
	title: 'Zeitpläne',
	text: 'Updates, die automatisch laufen.',
	missed: 'Geplante Updates sind nicht gestartet. Der Grund steht unten.',
	understood: 'Verstanden',
	none: 'Noch kein Zeitplan angelegt.',
	create: 'Neuer Zeitplan',
	/** Monday is the first one */
	weekdays,
	/** Followed by the time */
	daily: 'Jeden Tag',
	weekly: (weekday: number) => `Jeden ${weekdays[weekday - 1]}`,
	monthly: (day: number) => `Am ${day}. jedes Monats`,
	dayOfMonth: (day: number) => `${day}.`,
	all: { app: 'Alle mit Updates', os: 'Alle mit OS-Updates' },
	gone: (vmid: number) => `Container ${vmid} (gibt es nicht mehr)`,
	undoes: 'bei Fehler automatisch zurückrollen',
	paused: 'Pausiert',
	stillWaiting: (reason: string) => `Wartet noch: ${reason}`,
	next: (moment: string) => `Nächster Lauf: ${moment}`,
	remove: 'Zeitplan löschen',
	updatesRunning: 'Updates laufen',
	runNow: 'Jetzt ausführen',
	pause: 'Pausieren',
	resume: 'Fortsetzen',
	edit: 'Bearbeiten',
	marksLabel: 'Zeichen im Verlauf',
	outcomes: { ok: 'Alles aktualisiert', partly: 'Nicht alles aktualisiert', failed: 'Fehlgeschlagen', nothing: 'Nichts zu tun', missed: 'Nicht gestartet' },
	howTitle: 'So läuft es ab',
	how: [
		'Container ohne neue oder mit unbekannter Version bleiben unberührt.',
		'„Apps“ aktualisiert die App im Container, „OS“ die Pakete von Debian oder Ubuntu darunter. Danach startet der Container neu, wenn das nötig ist.',
		'Laufen gerade andere Updates oder ein Backup, wartet der Zeitplan bis zu 2 Stunden. Ist der Start dann noch nicht möglich, entfällt er bis zum nächsten Termin, und die Startseite meldet es.',
		'Automatisch zurückgerollt wird nur, wenn du es im Zeitplan einschaltest. Sonst findest du die Schaltfläche beim Dienst.',
		'Eine Version, die zurückgerollt werden musste, überspringen die Zeitpläne. Die nächste installieren sie wieder.'
	],
	history: {
		title: 'Verlauf',
		runs: (count: number) => plural(count, { one: '1 Lauf', other: `${count} Läufe` }),
		withProblems: (count: number) => `${count} mit Problemen`,
		noProblems: 'keine Probleme',
		missed: (count: number) => `${count} nicht gestartet`,
		now: 'jetzt',
		from: { daily: 'vor 2 Wochen', weekly: 'vor 12 Wochen', monthly: 'vor 1 Jahr' },
		to: { daily: 'in 3 Tagen', weekly: 'in 2 Wochen', monthly: 'in 2 Monaten' },
		sameVersion: 'Fertig, gleiche Version',
		notUpdated: 'Nicht aktualisiert',
		notStarted: 'Nicht gestartet',
		last: 'Zuletzt',
		run: 'Lauf',
		running: 'Läuft gerade. Das Ergebnis erscheint hier.',
		empty: 'Noch kein Lauf. Das Ergebnis erscheint danach hier.'
	},
	form: {
		what: 'Was aktualisieren',
		howOften: 'Wie oft',
		repeats: { daily: 'Täglich', weekly: 'Wöchentlich', monthly: 'Monatlich' },
		weekday: 'Wochentag',
		monthday: 'Tag im Monat',
		time: 'Uhrzeit',
		which: 'Welche Container',
		all: { app: 'Alle mit Updates, auch künftige Container', os: 'Alle mit OS-Updates, auch künftige Container' },
		some: 'Nur bestimmte Container',
		leftOut: 'Wird ausgelassen, solange unbekannt ist, ob es Updates gibt',
		snapshotHint: 'Container, bei denen kein Snapshot möglich ist, bekommen stattdessen ein Backup.',
		undo: 'Bei Fehler automatisch zurückrollen',
		undoHint: 'Antwortet der Dienst nach dem Update nicht mehr, stellt die App den Snapshot wieder her. Alle Daten, die seitdem hinzugekommen sind, gehen dabei verloren.',
		undoOnlySnapshots: 'Das gilt für jeden Container, der einen Snapshot bekommt. Container mit „Backup“ oder „Nichts“ rollt die App nicht zurück.',
		undoWithout: (services: string) => `Nicht möglich bei: ${services}. Dort fehlt die Adresse für den Funktionscheck. Du trägst sie beim Dienst ein.`,
		noUndo: {
			os: 'Bisher nur bei Apps möglich.',
			backup: 'Nur mit „Snapshot“ möglich. Ein Backup stellst du in Proxmox selbst wieder her.',
			none: 'Nur mit einem Snapshot möglich.'
		},
		save: 'Speichern',
		notSaved: 'Nicht gespeichert.'
	},
	/** Why a run did not start */
	reasons: {
		appOff: 'Die App lief zu dieser Zeit nicht durchgehend.',
		unexpected: 'Beim Start gab es einen unerwarteten Fehler.',
		otherUpdates: 'Es liefen bereits andere Updates.',
		backup: 'Es lief gerade ein Backup.',
		noHelper: (hosts: string) => `Der Update Agent war nicht erreichbar: ${hosts}.`,
		problem: (title: string) => `${title}.`
	},
	started: 'Läuft gerade.',
	/** `skipped`: services whose new version had to be undone. `unknown`: how many could not be checked. */
	nothing: (skipped: string[], unknown: number) =>
		`${skipped.length > 0 ? `Keine neuen Updates. Übersprungen, weil das letzte Update fehlgeschlagen ist: ${skipped.join(', ')}.` : 'Nichts zu aktualisieren.'}${
			unknown > 0 ? ` Bei ${plural(unknown, { one: '1 Container', other: `${unknown} Containern` })} ist unbekannt, ob es ein Update gibt.` : ''
		}`,
	refused: {
		gone: 'Diesen Zeitplan gibt es nicht mehr.',
		tooMany: (most: number) => `Mehr als ${most} Zeitpläne sind nicht möglich.`,
		notNow: (reason: string) => `Gerade nicht möglich. ${reason}`,
		cannotUpdate: 'Einer der gewählten Container lässt sich nicht aktualisieren.',
		pickRepeat: 'Wähle, wie oft der Zeitplan läuft.',
		pickWeekday: 'Wähle einen Wochentag.',
		pickMonthday: 'Wähle einen Tag zwischen 1 und 28.',
		pickTime: 'Gib eine Uhrzeit an, zum Beispiel 04:00.',
		unknownZone: 'Die Zeitzone ist unbekannt.',
		pickBackup: 'Wähle, wie vorher gesichert wird.',
		pickContainer: 'Wähle mindestens einen Container.'
	}
};
