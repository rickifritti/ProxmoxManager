import { pluralOf } from '../plural.ts';

const plural = pluralOf('de');
const packages = (count: number) => plural(count, { one: '1 Paket', other: `${count} Pakete` });

/** Updating containers and hosts */
export default {
	title: 'Updates',
	kindsLabel: 'Art der Updates',
	kinds: { app: 'Apps', os: 'OS' },
	status: 'Stand',
	headline: { app: 'Updates da', os: 'OS-Updates da', none: 'Keine Updates gefunden', good: 'Alles aktuell' },
	current: (count: number) => `${count} aktuell`,
	unknown: (count: number) => `${count} unbekannt`,
	none: {
		app: 'Aktualisieren kann die App nur Container mit dem Tag „community-script“. Hier gibt es keine.',
		os: 'OS-Updates kann die App nur in Containern mit Debian oder Ubuntu. Hier gibt es keine.'
	},
	selectAll: 'Alle auswählen',
	restartNote: 'Nach dem Update startet ein Container neu, wenn seine Programme sonst alte Pakete weiter nutzen würden.',
	unclearTitle: 'Unbekannt, ob es ein Update gibt',
	currentTitle: { app: 'Aktuell', os: 'OS ist aktuell' },
	excludedTitle: { app: 'Hier geht der Update-Befehl nicht', os: 'Hier gehen keine OS-Updates' },
	nothingPicked: 'Noch nichts gewählt',
	start: 'Jetzt aktualisieren',
	starting: 'Startet …',
	noStorageFor: (services: string) => `„Backup“ geht hier nicht, weil es in Proxmox keinen Speicher dafür gibt: ${services}`,
	options: 'Optionen für diesen Lauf',
	backupAll: 'Alle vorher sichern',
	onError: { title: 'Übrige Container nach einem Fehler', continue: 'Weitermachen', stop: 'Anhalten' },
	/** The short one is for small phones */
	clear: { long: 'Auswahl aufheben', short: 'aufheben' },
	backupOf: (service: string) => `${service} vorher sichern`,
	noSnapshot: 'Kein Snapshot möglich, der Container nutzt einen Ordner vom Host:',
	folderNotInBackup: 'Der Ordner ist nicht im Backup.',
	version: (version: string) => `Version ${version}`,
	checkedAt: (system: string, moment: string) => `${system} · geprüft ${moment}`,
	searching: 'Es wird nach Paketen gesucht …',
	checkingVersion: 'Die Version wird geprüft …',
	otherSources: (packages: string) => `Dabei sind auch Pakete aus anderen Quellen: ${packages}`,
	backups: {
		service: { label: 'Wie beim Dienst', hint: 'Es gilt, was beim jeweiligen Dienst eingestellt ist. Steht dort „Nichts“, läuft das Update ohne Sicherung.', summary: 'Sicherung wie beim Dienst' },
		snapshot: { label: 'Snapshot', hint: 'Dauert Sekunden. Danach geht Zurückrollen mit einem Klick.', summary: 'Mit Snapshot' },
		backup: { label: 'Backup', hint: 'Dauert länger. Wiederherstellen geht nur in Proxmox.', summary: 'Mit Backup' },
		none: { label: 'Nichts', hint: 'Geht das Update schief, gibt es keinen Weg zurück.', summary: 'Ohne Sicherung' }
	},
	steps: { check: 'Prüfen', backup: 'Sichern', update: 'Update', restart: 'Neustart', rollback: 'Zurückrollen', verify: 'Funktionscheck', cleanup: 'Löschen' },
	/** Read aloud before the name of a step */
	stepDone: 'Erledigt:',
	stepNow: 'Läuft:',
	stoppedHere: 'Hier war Schluss:',
	/** For example "Debian 13 · 14 Pakete, davon 3 Sicherheitsupdates" */
	system: (name: string, count: number, security: number) =>
		`${name} · ${packages(count)}${security === 0 ? '' : `, davon ${plural(security, { one: '1 Sicherheitsupdate', other: `${security} Sicherheitsupdates` })}`}`,
	systemDone: (count: number, restarted: boolean) =>
		count === 0 ? 'Fertig, es gab nichts zu aktualisieren' : `${packages(count)} aktualisiert${restarted ? ', Container neu gestartet' : ''}`,
	plan: {
		app: (count: number) => plural(count, { one: '1 Update', other: `${count} Updates` }),
		os: (count: number) => plural(count, { one: '1 OS-Update', other: `${count} OS-Updates` }),
		snapshot: (count: number) => `${count} mit Snapshot`,
		backup: (count: number) => `${count} mit Backup`,
		none: (count: number) => `${count} ohne Sicherung`
	},
	/** Why the app cannot update something */
	impossible: {
		own: 'Hier läuft ProxmoxManager selbst. Neue Versionen holst du mit „update“ in der Konsole dieses Containers.',
		vm: 'Der Update-Befehl geht nur in Containern, nicht in VMs. Aktualisiere sie direkt in der VM.',
		noTag: 'Der Update-Befehl geht hier nicht, weil dem Container das Tag „community-script“ fehlt.',
		ownSystem: 'Hier läuft ProxmoxManager selbst. Gib in der Konsole dieses Containers „apt update && apt upgrade“ ein.',
		vmSystem: 'Das geht nur in Containern, nicht in VMs. Aktualisiere das System direkt in der VM.',
		otherSystem: 'Das geht bisher nur mit Debian und Ubuntu.'
	},
	/** Why it is unknown whether there is an update */
	reasons: {
		noHelper: 'Dafür fehlt der Update Agent auf dem Host.',
		notRunning: 'Der Dienst läuft nicht.',
		nextCheck: 'Die Version wird beim nächsten Abgleich geprüft.',
		hostOffline: 'Der Host ist offline.',
		hostSources: 'Nicht alle Paketquellen des Hosts haben geantwortet.',
		hostFailed: 'Der Host ließ sich nicht abfragen.',
		sources: 'Nicht alle Paketquellen des Containers haben geantwortet.',
		failed: 'Der Container ließ sich nicht abfragen.',
		noInstalled: 'Die installierte Version ist nicht hinterlegt.',
		noLatest: 'Die neueste Version ist gerade nicht abrufbar.',
		cannotCompare: 'Für diesen Dienst lässt sich die Version nicht vergleichen.',
		retired: 'Der Update-Befehl nutzt eine abgeschaltete Adresse.',
		gitHub: 'GitHub ist gerade nicht erreichbar.'
	},
	onlyRunning: 'Geht nur, wenn der Dienst läuft.',
	refused: {
		pickKind: 'Wähle, was aktualisiert werden soll.',
		pickBackup: 'Wähle, wie vor dem Update gesichert wird.',
		pickEachBackup: 'Wähle für jeden Dienst, wie vorher gesichert wird.',
		pickFirst: 'Wähle zuerst, was aktualisiert werden soll.',
		pickOnError: 'Wähle, was bei einem Fehler passiert.',
		unknownService: 'Einen der gewählten Dienste gibt es nicht.',
		own: 'In diesem Container läuft die App selbst. Sie aktualisiert ihn nie.',
		system: 'OS-Updates kann die App bisher nur in Containern mit Debian oder Ubuntu.',
		alreadyUpdating: 'Für diesen Dienst läuft schon ein Update.',
		notRunning: 'Der Dienst läuft nicht. Starte ihn zuerst.',
		noSnapshot: 'Ein Snapshot geht hier nicht. Wähle stattdessen „Backup“.',
		noStorage: 'In Proxmox gibt es auf diesem Host keinen Speicher für Backups.',
		snapshotGone: 'Zu diesem Update gibt es keinen Snapshot.',
		confirmRollback: 'Zurückrollen braucht eine Bestätigung.',
		otherAction: 'Für diesen Dienst läuft gerade eine andere Aktion.',
		serviceGone: 'Diesen Dienst gibt es nicht mehr.',
		hostOffline: (host: string) => `Host ${host} ist offline.`,
		alreadyActive: 'Es läuft schon ein Lauf mit mehreren Updates.'
	},
	/** Several updates, one after the other */
	run: {
		active: 'Laufende Updates',
		last: 'Letzter Lauf',
		title: { app: (text: string) => text, os: (text: string) => `OS: ${text}` },
		done: (count: number, all: number) => `${count} von ${all} erledigt`,
		bySchedule: 'Nach Zeitplan',
		details: 'Details stehen beim jeweiligen Dienst.',
		cancelled: 'Abgebrochen. Der laufende Container wird noch fertig.',
		oneByOne: 'Einer nach dem anderen. Du kannst die Seite schließen, es läuft weiter.',
		dismiss: 'Ausblenden',
		progress: 'Fortschritt',
		states: {
			waiting: 'Wartet',
			running: 'Läuft',
			done: 'Aktualisiert',
			needs_input: 'Bitte selbst machen',
			rolled_back: 'Zurückgerollt',
			failed: 'Fehlgeschlagen',
			interrupted: 'Unterbrochen',
			skipped: 'Übersprungen'
		},
		changed: (from: string, to: string) => `Von ${from} auf ${to}`,
		sameVersion: 'Fertig, die Version hat sich nicht geändert',
		wantsRestart: 'Der Container möchte neu gestartet werden.'
	},
	queue: {
		waitingFor: (problem: string) => `${problem}. Die Warteschlange wartet.`,
		hostBusy: (host: string) => `Auf ${host} läuft gerade noch etwas anderes. Die Warteschlange wartet.`,
		cancelled: { title: 'Nicht mehr gestartet', hint: 'Du hast den Lauf vorher abgebrochen.' },
		stopped: { title: 'Nicht mehr gestartet', hint: 'Davor ist ein Update fehlgeschlagen, und der Lauf sollte dann anhalten.' },
		cancelledDetail: 'Abgebrochen',
		stoppedDetail: 'Angehalten nach einem Fehler',
		lost: { title: 'Das Ergebnis ist unbekannt', hint: 'Der Agent auf dem Host antwortet nicht. Prüfe, ob der Dienst läuft.' },
		notPossible: 'Nicht möglich'
	},
	hosts: {
		title: 'Proxmox-Hosts',
		text: 'Hosts aktualisierst du selbst. Die App zeigt nur, was wartet.',
		byHand: 'Bitte selbst machen',
		restartOpen: 'Neustart offen',
		oldHelper: 'Dafür ist der Update Agent zu alt.',
		newKernel: 'Ein neuer Kernel ist dabei. Danach muss der Host neu starten.',
		kernelWaits: 'Ein neuer Kernel ist schon installiert. Er läuft erst nach einem Neustart.',
		incomplete: 'Nicht alle Paketquellen haben geantwortet, vielleicht fehlen Pakete.',
		enterprise: 'Die Enterprise-Quelle braucht ein Abo. Ohne Abo schaltest du sie in Proxmox beim Host unter „Updates“ > „Repositories“ ab und fügst dort „No-Subscription“ hinzu.',
		updateHelper: 'Update Agent aktualisieren',
		current: 'Aktuell',
		howTo: 'So aktualisierst du einen Host',
		/** With a link in the middle */
		checkBackups: { before: 'Prüfe unter ', link: 'Backups', after: ', ob alle Dienste gesichert sind. Für den Host selbst gibt es keinen Snapshot.' },
		openShell: 'Klick in Proxmox den Host an, öffne „Shell“ und füge das ein. Es fragt noch einmal nach, bevor es etwas ändert.',
		command: 'Befehl zum Aktualisieren des Hosts',
		restart: 'Ist ein neuer Kernel dabei, starte den Host danach neu. Alle Dienste auf ihm sind so lange weg.',
		oneByOne: 'Nimm dir erst dann den nächsten Host vor, wenn auf diesem alles wieder läuft.'
	},
	/** The container that ProxmoxManager itself runs in */
	own: {
		text: 'Diesen Container aktualisierst du selbst. Die App zeigt nur, was wartet.',
		howTo: 'So aktualisierst du ihn',
		openConsole: 'Warte, bis keine anderen Updates mehr laufen. Klick dann in Proxmox diesen Container an, öffne „Konsole“, melde dich als root an und gib das ein:',
		command: 'Befehl für die OS-Updates dieses Containers'
	},
	/** On the page of one service */
	panel: {
		available: (version: string) => `Version ${version} ist da.`,
		installed: (version: string) => `Installiert ist ${version}.`,
		current: (version: string) => `Aktuell, Version ${version}`,
		unknown: 'Ob es ein Update gibt, ist unbekannt.',
		skipped: (version: string) => `Zeitpläne überspringen Version ${version}, weil der Dienst danach nicht mehr lief. Die nächste Version probieren sie wieder. Von Hand kannst du jederzeit aktualisieren.`,
		systemAvailable: 'OS-Updates sind da.',
		systemCurrent: (name: string) => `OS aktuell, ${name}`,
		systemChecking: 'Es wird nach OS-Updates gesucht …',
		systemUnknown: 'Ob es OS-Updates gibt, ist unbekannt.',
		rolledBack: 'Zurückgerollt',
		changed: (from: string, to: string) => `Aktualisiert von ${from} auf ${to}`,
		wasRolledBack: 'Dieses Update wurde zurückgerollt.',
		snapshot: (name: string) => `Snapshot: ${name}`,
		snapshotGone: 'Den Snapshot dazu gibt es nicht mehr.',
		hasBackup: 'Es gibt ein Backup. Wiederherstellen geht nur in Proxmox.',
		noWayBack: 'Ohne Sicherung aktualisiert. Zurückrollen geht deshalb nicht.',
		unverified: 'Ohne Funktionscheck, weil keine Adresse eingetragen ist.',
		rollBack: 'Zurückrollen',
		mute: 'Nicht mehr melden',
		keepsRunning: 'Du kannst die Seite schließen. Das Update läuft weiter.',
		backupFirst: 'Vorher sichern',
		goesTo: (storage: string) => `Es landet auf ${storage}.`,
		notInBackup: 'Nicht im Backup:',
		noSnapshot: (folders: string) => `Ein Snapshot geht hier nicht, weil der Container einen Ordner vom Host nutzt: ${folders}`,
		noStorage: '„Backup“ geht nicht: In Proxmox gibt es auf diesem Host keinen Speicher dafür.',
		remember: 'Für diesen Dienst merken',
		startSystem: 'OS aktualisieren',
		earlier: 'Frühere Läufe',
		rolledBackMark: 'zurückgerollt',
		log: 'Protokoll',
		logEmpty: 'Das Protokoll ist leer.',
		logLoading: 'Protokoll wird geladen …',
		confirm: {
			title: (service: string) => `${service} zurückrollen?`,
			text: 'Der Dienst kehrt zum Stand vor dem Update zurück. Alle Daten, die seitdem dazugekommen sind, gehen verloren. Dabei startet er neu.'
		}
	},
	copy: { button: 'Kopieren', named: (name: string) => `${name}: Kopieren`, done: 'Kopiert', byHand: 'Markiert, bitte selbst kopieren' }
};
