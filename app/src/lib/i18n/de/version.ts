/** The version of the app itself, and updating it */
export default {
	version: (version: string) => `Version ${version}`,
	available: (version: string) => `${version} ist verfügbar`,
	checked: (moment: string) => `Aktuell, geprüft ${moment}`,
	unchecked: 'Noch nicht geprüft',
	check: 'Jetzt prüfen',
	show: 'Update ansehen',
	beta: {
		label: 'Beta-Versionen erhalten',
		hint: 'Neue Versionen vor der Veröffentlichung testen',
		/** Switched off while a beta is running */
		stays: (version: string) => `${version} bleibt installiert, bis eine neuere normale Version erscheint`,
		title: 'Beta-Versionen erhalten?',
		points: [
			'Beta-Versionen sind zum Testen gedacht und können Fehler enthalten.',
			'Zurück auf eine ältere Version geht es nicht per Klick. Auch wenn du den Schalter ausschaltest, bleibt eine Beta installiert, bis eine neuere normale Version erscheint.',
			'Eine Beta wird nie automatisch installiert. Du startest jedes Update selbst.'
		],
		turnOn: 'Einschalten'
	},
	steps: { download: 'Herunterladen', backup: 'Sichern', restart: 'Neustart', verify: 'Prüfen' },
	stepBack: 'Alte Version wiederherstellen',
	/** Read out before the name of a step */
	marks: { done: 'Erledigt:', now: 'Läuft:', failed: 'Fehlgeschlagen:' },
	finished: (version: string) => `Fertig, Version ${version} läuft`,
	helpersLeft: 'Aktualisiere jetzt noch die Update Agents auf den Hosts.',
	showCommands: 'Befehle anzeigen',
	nothingLeft: 'Weitere Schritte sind nicht nötig.',
	next: 'Weiter',
	failed: 'Das Update ist fehlgeschlagen',
	updatingTo: (version: string) => `Update auf ${version}`,
	/** Followed by the command */
	lost: 'Die App antwortet nicht mehr. Die Ursache zeigt dieser Befehl in der Konsole des Containers:',
	goingBack: 'Die neue Version startet nicht. Die alte wird wiederhergestellt.',
	away: 'Die App startet neu und ist gleich wieder erreichbar.',
	keepOpen: 'Lass das Fenster geöffnet. Die App ist zwischendurch kurz nicht erreichbar.',
	reload: 'Seite neu laden',
	whatsNew: (version: string) => `Installiert ist ${version}. Das ist neu:`,
	changes: 'Änderungen',
	newHelper: 'Neuer Update Agent',
	noNotes: 'Ohne Beschreibung.',
	afterwards: { title: 'Danach ist noch ein Schritt nötig:', text: 'Aktualisiere auf jedem Host den Update Agent. Den Befehl zeigt dir die App.' },
	lastTry: (message: string) => `Letzter Versuch: ${message}`,
	about: 'Dauert etwa eine Minute. Die Datenbank wird vorher gesichert. Startet die neue Version nicht, wird die alte automatisch wiederhergestellt.',
	start: 'Jetzt aktualisieren',
	starting: 'Startet …',
	byHand: 'Gib in der Konsole des Containers ein:',
	command: 'Befehl',
	current: 'ProxmoxManager ist aktuell',
	refused: {
		noRelease: 'Diese Installation ist kein Release und lässt sich hier nicht aktualisieren.',
		busy: 'Gerade laufen noch Updates von Containern. Warte, bis sie fertig sind.',
		onlyConsole: 'Das ist hier nur in der Konsole des Containers möglich, mit „update“.',
		nothingNew: 'Es gibt gerade keine neuere Version.',
		running: 'Das Update läuft bereits.',
		github: 'GitHub ist gerade nicht erreichbar. Versuche es später noch einmal.'
	},
	/** Why the last try did not work */
	problems: {
		unknown: 'Gib in der Konsole des Containers „update“ ein, dann siehst du die Ursache.',
		notStarted: 'Das Update ist nicht gestartet. Gib in der Konsole des Containers „update“ ein, dann siehst du die Ursache.',
		interrupted: 'Das Update wurde unterbrochen. Gib in der Konsole des Containers „update“ ein, dann siehst du die Ursache.'
	},
	/** Problems that deploy/container/update.mjs names. The same texts are in texts.mjs there, for the console. */
	container: {
		unknownVersion: (version: string) => `Unbekannte Version: ${version}`,
		noRelease: 'Auf GitHub gibt es kein passendes Release, oder das Projekt ist nicht öffentlich.',
		limit: 'GitHub lässt gerade keine weiteren Anfragen zu. Versuche es in einer Stunde noch einmal.',
		github: (status: string) => `GitHub antwortet mit ${status}.`,
		repo: (folder: string) => `${folder}/repo ist ungültig.`,
		tag: (tag: string) => `Das neueste Release hat keine gültige Version: ${tag}`,
		signature: 'Die Signatur fehlt oder stimmt nicht. Es wurde nichts geändert.',
		checksum: 'Die Prüfsumme stimmt nicht. Es wurde nichts geändert.',
		content: 'Das Paket enthält eine andere Version. Es wurde nichts geändert.',
		/** The cause can be one of these texts too. */
		back: (version: string, cause: string) => `Das Update ist fehlgeschlagen, Version ${version} läuft wieder. Ursache: ${cause}. Details zeigt: journalctl -u proxmoxmanager -n 50`,
		answer: (status: string) => `Antwort ${status}`,
		noAnswer: 'keine Antwort'
	}
};
