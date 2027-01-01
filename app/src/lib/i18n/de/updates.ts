import { pluralOf } from '../plural.ts';

const plural = pluralOf('de');
const packages = (count: number) => plural(count, { one: '1 Paket', other: `${count} Pakete` });

/** Updating containers and hosts */
export default {
	title: 'Updates',
	kindsLabel: 'Art der Updates',
	kinds: { app: 'Apps', os: 'OS' },
	status: 'Stand',
	headline: { app: 'Updates verfügbar', os: 'OS-Updates verfügbar', byHand: 'Neue Version verfügbar', none: 'Keine Updates gefunden', good: 'Alles aktuell' },
	current: (count: number) => `${count} aktuell`,
	unknown: (count: number) => `${count} unbekannt`,
	byHand: (count: number) => `${count} ohne Update-Befehl`,
	none: {
		app: 'Aktualisieren kann die App nur Container mit dem Tag „community-script“. Hier gibt es keine.',
		os: 'OS-Updates unterstützt die App nur in Containern mit Debian oder Ubuntu. Hier gibt es keine.'
	},
	selectAll: 'Alle auswählen',
	restartNote: 'Nach dem Update startet ein Container neu, wenn seine Programme sonst alte Pakete weiter nutzen würden.',
	unclearTitle: 'Unbekannt, ob es ein Update gibt',
	byHandTitle: 'Ohne Update-Befehl',
	currentTitle: { app: 'Aktuell', os: 'OS ist aktuell' },
	excludedTitle: { app: 'Update-Befehl nicht möglich', os: 'OS-Updates nicht möglich' },
	nothingPicked: 'Noch nichts ausgewählt',
	start: 'Jetzt aktualisieren',
	starting: 'Startet …',
	noStorageFor: (services: string) => `„Backup“ ist hier nicht möglich, weil es in Proxmox keinen Speicher dafür gibt: ${services}`,
	options: 'Optionen für diesen Lauf',
	backupAll: 'Alle vorher sichern',
	onError: { title: 'Übrige Container nach einem Fehler', continue: 'Fortfahren', stop: 'Anhalten' },
	/** The short one is for small phones */
	clear: { long: 'Auswahl aufheben', short: 'aufheben' },
	backupOf: (service: string) => `${service} vorher sichern`,
	noSnapshot: 'Kein Snapshot möglich, der Container nutzt einen Ordner vom Host:',
	noSnapshotStorage: 'Kein Snapshot möglich: Mindestens eine Platte des Containers liegt auf einem Speicher, der keine Snapshots kann.',
	folderNotInBackup: 'Der Ordner ist nicht im Backup.',
	version: (version: string) => `Version ${version}`,
	checkedAt: (system: string, moment: string) => `${system} · geprüft ${moment}`,
	searching: 'Es wird nach Paketen gesucht …',
	checkingVersion: 'Die Version wird geprüft …',
	otherSources: (packages: string) => `Dabei sind auch Pakete aus anderen Quellen: ${packages}`,
	backups: {
		service: { label: 'Wie beim Dienst', hint: 'Es gilt, was beim jeweiligen Dienst eingestellt ist. Steht dort „Nichts“, läuft das Update ohne Sicherung.', summary: 'Sicherung wie beim Dienst' },
		snapshot: { label: 'Snapshot', hint: 'Dauert Sekunden. Danach ist Zurückrollen mit einem Klick möglich.', summary: 'Mit Snapshot' },
		backup: { label: 'Backup', hint: 'Dauert länger. Wiederherstellen ist nur in Proxmox möglich.', summary: 'Mit Backup' },
		none: { label: 'Nichts', hint: 'Schlägt das Update fehl, lässt sich der alte Stand nicht wiederherstellen.', summary: 'Ohne Sicherung' }
	},
	steps: { check: 'Prüfen', backup: 'Sichern', update: 'Update', restart: 'Neustart', rollback: 'Zurückrollen', verify: 'Funktionscheck', cleanup: 'Löschen' },
	/** Read aloud before the name of a step */
	stepDone: 'Erledigt:',
	stepNow: 'Läuft:',
	stoppedHere: 'Hier abgebrochen:',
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
		own: 'Hier läuft Undryx Server selbst. Neue Versionen installierst du mit „update“ in der Konsole dieses Containers.',
		vm: 'Der Update-Befehl funktioniert nur in Containern, nicht in VMs. Aktualisiere sie direkt in der VM.',
		noTag: 'Der Update-Befehl ist hier nicht möglich, weil dem Container das Tag „community-script“ fehlt.',
		ownSystem: 'Hier läuft Undryx Server selbst. Gib in der Konsole dieses Containers „apt update && apt upgrade“ ein.',
		vmSystem: 'Das ist nur in Containern möglich, nicht in VMs. Aktualisiere das System direkt in der VM.',
		otherSystem: 'Das ist bisher nur mit Debian und Ubuntu möglich.'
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
		consent: 'Eine Paketquelle des Containers braucht deine Zustimmung.',
		failed: 'Der Container ließ sich nicht abfragen.',
		noInstalled: 'Die installierte Version ist nicht hinterlegt.',
		noLatest: 'Die neueste Version ist gerade nicht abrufbar.',
		cannotCompare: 'Für diesen Dienst lässt sich die Version nicht vergleichen.',
		retired: 'Der Update-Befehl nutzt eine abgeschaltete Adresse.',
		gitHub: 'GitHub ist gerade nicht erreichbar.',
		plainSystem: 'In diesem Container läuft keine App aus den Community Scripts, nur das System.',
		packages: 'Diese App kommt aus den Paketen des Systems. Wartende Pakete stehen unter „OS“.',
		/** The update command does nothing for these apps */
		byHand: {
			web: 'Diese App aktualisierst du in ihrer Weboberfläche.',
			itself: 'Diese App aktualisiert sich selbst.',
			new: 'Für eine neue Version brauchst du einen neuen Container, in den du deine Konfiguration überträgst.',
			none: 'Die Community Scripts bieten für diese App kein Update an.',
			gone: 'Die Community Scripts pflegen diese App nicht mehr.',
			waiting: (installed: string, latest: string, how: string) => `Version ${latest} ist verfügbar, installiert ist ${installed}. ${how}`,
			current: (installed: string, how: string) => `Version ${installed} ist aktuell. ${how}`
		}
	},
	/** What to know before the update of some apps. Each one names the version it is about. */
	cautions: {
		stops: 'Bei älteren Installationen stellt dieses Update Fragen. Dann hält es an, und du startest es in der Konsole des Containers mit „update“.',
		paperless: 'Auf Version 3 wechselst du nur in der Konsole des Containers mit „update“. Verschlüsselte Dokumente musst du vorher entschlüsseln.',
		giteaMirror: 'Auf Version 3 wechselst du nur in der Konsole des Containers mit „update“. Dabei geht die gesamte Konfiguration verloren.',
		vikunja: 'Auf Version 1 oder neuer wechselst du nur in der Konsole des Containers mit „update“. Danach musst du „/etc/vikunja/config.yml“ anpassen.',
		ironclaw: 'Auf Version 1 wechselst du nur in der Konsole des Containers mit „update“. Chats, Einstellungen und Kanäle sind danach leer.',
		tududi: 'Auf Version 2 wechselst du nur in der Konsole des Containers mit „update“. API-Tokens, Zwei-Faktor-Anmeldung und Push richtest du danach neu ein.',
		stalwart: 'Auf Version 1 wechselst du nur in der Konsole des Containers mit „update“. Währenddessen ist der Mailserver nicht erreichbar.',
		seerr: 'Der Nachfolger dieser App heißt Seerr. Dorthin wechselst du nur in der Konsole des Containers mit „update“.',
		komodo: 'Version 2 bekommst du erst, wenn du in der Konsole des Containers „update“ startest und der Umstellung zustimmst.',
		newContainer: (version: string) => `Von Version ${version} auf eine neuere kommst du nur mit einem neuen Container.`,
		pangolin: 'Ab Version 1.20 braucht Pangolin PostgreSQL. Nutzt dieser Container noch SQLite, kommst du nur mit einem neuen Container weiter.',
		authentik: 'Ab Version 2026.11 braucht authentik eine feste Adresse (AUTHENTIK_WEB__BASE_URL). Fehlt sie, hält das Update an. Versionen vor 2026.5 lehnt das Skript ab.',
		erpnext: 'Von Version 15 wechselt dieses Update ohne Rückfrage auf Version 16. Wähle vorher „Snapshot“ oder „Backup“.',
		martin: 'Version 2 entfernt veraltete Einstellungen und braucht für Datenbanken PostgreSQL 15 und PostGIS 3.5.',
		reitti: 'Ab Version 5 braucht jedes API-Token ein Gerät, sonst nimmt Reitti keine Standorte mehr an. Prüfe das nach dem Update.',
		langfuse: 'Das Skript kann Änderungen an der Datenbank nicht rückgängig machen. Wähle vorher „Snapshot“ oder „Backup“.',
		debian: (version: string) => `Dieses Update braucht Debian 13. In diesem Container läuft Debian ${version}.`
	},
	onlyRunning: 'Nur möglich, wenn der Dienst läuft.',
	refused: {
		pickKind: 'Wähle, was aktualisiert werden soll.',
		pickBackup: 'Wähle, wie vor dem Update gesichert wird.',
		pickEachBackup: 'Wähle für jeden Dienst, wie vorher gesichert wird.',
		pickFirst: 'Wähle zuerst, was aktualisiert werden soll.',
		pickOnError: 'Wähle, was bei einem Fehler passiert.',
		unknownService: 'Einer der gewählten Dienste existiert nicht.',
		own: 'In diesem Container läuft die App selbst. Sie aktualisiert ihn nie.',
		system: 'OS-Updates unterstützt die App bisher nur in Containern mit Debian oder Ubuntu.',
		alreadyUpdating: 'Für diesen Dienst läuft bereits ein Update.',
		notRunning: 'Der Dienst läuft nicht. Starte ihn zuerst.',
		noSnapshot: 'Ein Snapshot ist hier nicht möglich. Wähle stattdessen „Backup“.',
		noStorage: 'In Proxmox gibt es auf diesem Host keinen Speicher für Backups.',
		snapshotGone: 'Zu diesem Update gibt es keinen Snapshot.',
		notUndoable: 'Dieses Update lässt sich nicht mehr zurückrollen. Es ist schon zurückgerollt, oder es gab danach ein neueres.',
		confirmRollback: 'Das Zurückrollen muss bestätigt werden.',
		otherAction: 'Für diesen Dienst läuft gerade eine andere Aktion.',
		serviceGone: 'Diesen Dienst gibt es nicht mehr.',
		hostOffline: (host: string) => `Host ${host} ist offline.`,
		alreadyActive: 'Ein Lauf mit mehreren Updates ist bereits aktiv.'
	},
	/** Several updates, one after the other */
	run: {
		active: 'Laufende Updates',
		last: 'Letzter Lauf',
		title: { app: (text: string) => text, os: (text: string) => `OS: ${text}` },
		done: (count: number, all: number) => `${count} von ${all} erledigt`,
		bySchedule: 'Nach Zeitplan',
		details: 'Details stehen beim jeweiligen Dienst.',
		cancelled: 'Abgebrochen. Der laufende Container wird noch abgeschlossen.',
		oneByOne: 'Die Updates laufen nacheinander. Du kannst die Seite schließen, sie laufen weiter.',
		dismiss: 'Ausblenden',
		progress: 'Fortschritt',
		states: {
			waiting: 'Wartet',
			running: 'Läuft',
			done: 'Aktualisiert',
			needs_input: 'Manuelles Update nötig',
			rolled_back: 'Zurückgerollt',
			failed: 'Fehlgeschlagen',
			interrupted: 'Unterbrochen',
			skipped: 'Übersprungen'
		},
		changed: (from: string, to: string) => `Von ${from} auf ${to}`,
		sameVersion: 'Fertig, die Version hat sich nicht geändert',
		wantsRestart: 'Der Container muss neu gestartet werden.'
	},
	queue: {
		waitingFor: (problem: string) => `${problem}. Die Warteschlange wartet.`,
		hostBusy: (host: string) => `Auf ${host} läuft noch eine andere Aufgabe. Die Warteschlange wartet.`,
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
		byHand: 'Manuelles Update nötig',
		restartOpen: 'Neustart offen',
		oldHelper: 'Dafür ist der Update Agent zu alt.',
		newKernel: 'Das Update enthält einen neuen Kernel. Danach muss der Host neu starten.',
		kernelWaits: 'Ein neuer Kernel ist bereits installiert. Er läuft erst nach einem Neustart.',
		incomplete: 'Nicht alle Paketquellen haben geantwortet, möglicherweise fehlen Pakete.',
		enterprise: 'Die Enterprise-Quelle erfordert ein Abonnement. Ohne Abonnement schaltest du sie in Proxmox beim Host unter „Updates“ > „Repositories“ ab und fügst dort „No-Subscription“ hinzu.',
		updateHelper: 'Update Agent aktualisieren',
		current: 'Aktuell',
		howTo: 'So aktualisierst du einen Host',
		/** With a link in the middle */
		checkBackups: { before: 'Prüfe unter ', link: 'Backups', after: ', ob alle Dienste gesichert sind. Für den Host selbst gibt es keinen Snapshot.' },
		openShell: 'Wähle in Proxmox den Host aus, öffne „Shell“ und füge den Befehl ein. Er fragt noch einmal nach, bevor er etwas ändert.',
		command: 'Befehl zum Aktualisieren des Hosts',
		restart: 'Enthält das Update einen neuen Kernel, starte den Host danach neu. Alle Dienste darauf sind währenddessen nicht erreichbar.',
		oneByOne: 'Aktualisiere den nächsten Host erst, wenn auf diesem alles wieder läuft.'
	},
	/** The container that Undryx Server itself runs in */
	own: {
		text: 'Diesen Container aktualisierst du selbst. Die App zeigt nur, was wartet.',
		howTo: 'So aktualisierst du ihn',
		openConsole: 'Warte, bis keine anderen Updates mehr laufen. Wähle dann in Proxmox diesen Container aus, öffne „Konsole“, melde dich als root an und gib diesen Befehl ein:',
		command: 'Befehl für die OS-Updates dieses Containers'
	},
	/** On the page of one service */
	panel: {
		available: (version: string) => `Version ${version} ist verfügbar.`,
		installed: (version: string) => `Installiert ist ${version}.`,
		current: (version: string) => `Aktuell, Version ${version}`,
		unknown: 'Ob es ein Update gibt, ist unbekannt.',
		skipped: (version: string) => `Zeitpläne überspringen Version ${version}, weil der Dienst danach nicht mehr lief. Die nächste Version installieren sie wieder. Manuell kannst du jederzeit aktualisieren.`,
		systemAvailable: 'OS-Updates sind verfügbar.',
		systemCurrent: (name: string) => `OS aktuell, ${name}`,
		systemChecking: 'Es wird nach OS-Updates gesucht …',
		systemUnknown: 'Ob es OS-Updates gibt, ist unbekannt.',
		rolledBack: 'Zurückgerollt',
		changed: (from: string, to: string) => `Aktualisiert von ${from} auf ${to}`,
		wasRolledBack: 'Dieses Update wurde zurückgerollt.',
		snapshot: (name: string) => `Snapshot: ${name}`,
		snapshotGone: 'Den Snapshot dazu gibt es nicht mehr.',
		hasBackup: 'Es gibt ein Backup. Wiederherstellen ist nur in Proxmox möglich.',
		noWayBack: 'Ohne Sicherung aktualisiert. Zurückrollen ist deshalb nicht möglich.',
		unverified: 'Ohne Funktionscheck, weil keine Adresse eingetragen ist.',
		rollBack: 'Zurückrollen',
		mute: 'Nicht mehr melden',
		muted: 'Wird nicht mehr gemeldet.',
		keepsRunning: 'Du kannst die Seite schließen. Das Update läuft weiter.',
		backupFirst: 'Vorher sichern',
		goesTo: (storage: string) => `Es wird auf ${storage} gespeichert.`,
		notInBackup: 'Nicht im Backup:',
		noSnapshot: (folders: string) => `Ein Snapshot ist hier nicht möglich, weil der Container einen Ordner vom Host nutzt: ${folders}`,
		noStorage: '„Backup“ ist nicht möglich: In Proxmox gibt es auf diesem Host keinen Speicher dafür.',
		remember: 'Für diesen Dienst merken',
		remembered: (choice: string) => `Gemerkt: Für diesen Dienst ist ab jetzt „${choice}“ vorgewählt.`,
		startSystem: 'OS aktualisieren',
		earlier: 'Frühere Läufe',
		rolledBackMark: 'zurückgerollt',
		log: 'Protokoll',
		logEmpty: 'Das Protokoll ist leer.',
		logLoading: 'Protokoll wird geladen …',
		confirm: {
			title: (service: string) => `${service} zurückrollen?`,
			text: 'Der Dienst kehrt zum Stand vor dem Update zurück. Alle Daten, die seitdem hinzugekommen sind, gehen verloren. Dabei startet er neu.'
		}
	},
	copy: { button: 'Kopieren', named: (name: string) => `${name}: Kopieren`, done: 'Kopiert', byHand: 'Markiert, bitte manuell kopieren' }
};
