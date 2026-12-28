export default {
	state: {
		unknown: 'Unbekannt',
		down: 'Ausgefallen',
		off: 'Aus',
		diskFull: 'Läuft, Platte fast voll',
		running: 'Läuft'
	},
	/** `of` names the action together with a service, for example in the search */
	power: {
		start: { label: 'Starten', busy: 'Startet', done: 'läuft', of: (title: string) => `${title} starten` },
		reboot: { label: 'Neu starten', busy: 'Startet neu', done: 'ist neu gestartet', of: (title: string) => `${title} neu starten` },
		shutdown: { label: 'Herunterfahren', busy: 'Fährt herunter', done: 'ist heruntergefahren', of: (title: string) => `${title} herunterfahren` },
		stop: { label: 'Hart stoppen', busy: 'Wird gestoppt', done: 'ist gestoppt', of: (title: string) => `${title} hart stoppen` }
	},
	jobs: {
		update: { busy: 'Wird aktualisiert', name: 'Update' },
		rollback: { busy: 'Wird zurückgerollt', name: 'Zurückrollen' },
		cleanup: { busy: 'Alter Snapshot wird gelöscht', name: 'Aufräumen' }
	},
	osUpdate: 'OS-Update',
	/** For example "8 aktualisiert, 1 übersprungen" */
	results: {
		done: (count: number) => `${count} aktualisiert`,
		skipped: (count: number) => `${count} übersprungen`,
		needs_input: (count: number) => `${count} manuell zu aktualisieren`,
		rolled_back: (count: number) => `${count} zurückgerollt`,
		failed: (count: number) => `${count} fehlgeschlagen`,
		interrupted: (count: number) => `${count} unterbrochen`
	},
	/** Puts the parts above together */
	together: (...parts: string[]) => parts.join(', '),
	card: {
		openLink: 'Öffnen',
		openNamed: (title: string) => `${title} öffnen`,
		updateNamed: (title: string) => `${title} aktualisieren`,
		update: 'Update',
		actions: (title: string) => `Aktionen für ${title}`,
		own: 'Hier läuft diese App. Deshalb lässt sie sich nicht stoppen.',
		addFavorite: 'Zu Favoriten',
		removeFavorite: 'Aus Favoriten entfernen',
		cpu: 'CPU',
		ram: 'RAM',
		disk: 'Platte'
	},
	confirmStop: {
		title: (title: string) => `${title} hart stoppen?`,
		text: 'Das entspricht einem Stromausfall. Nicht gespeicherte Daten gehen verloren, und Datenbanken können beschädigt werden. Sicherer ist Herunterfahren.'
	},
	notices: {
		close: 'Meldung schließen',
		undo: 'Rückgängig',
		again: 'Noch einmal versuchen',
		service: (vmid: number) => `Dienst ${vmid}`,
		mayBeOff: { title: 'darf aus sein', text: 'Ist er aus, wird das nicht mehr gemeldet.' },
		noBackup: { title: (count: number): string => (count === 1 ? 'braucht kein Backup' : 'brauchen kein Backup'), text: 'Das wird nicht mehr gemeldet. In Proxmox ändert sich nichts.' },
		change: 'Ändern kannst du es beim Dienst unter „Dienst anpassen“.'
	},
	quiet: {
		title: 'Welche brauchen kein Backup?',
		text: 'Sie werden dann nicht mehr gemeldet. In Proxmox ändert sich nichts.',
		all: 'Alle auswählen',
		none: 'Keinen auswählen'
	},
	refused: {
		noService: 'Diesen Dienst gibt es nicht.',
		noAction: 'Diese Aktion gibt es nicht.',
		noSetting: 'Diese Einstellung gibt es nicht.',
		pickOne: 'Wähle mindestens einen Dienst.',
		confirmStop: 'Hartes Stoppen muss bestätigt werden.',
		updating: 'Der Dienst wird gerade aktualisiert. Warte, bis der Vorgang abgeschlossen ist.',
		own: 'In diesem Container läuft die App selbst. Er lässt sich nur in Proxmox steuern.',
		busy: 'Für diesen Dienst läuft bereits eine Aktion.',
		state: 'Das ist im aktuellen Zustand nicht möglich.',
		notSaved: (problem: string) => `Nicht gespeichert. ${problem}.`,
		nothingHappened: (problem: string) => `${problem}. Es wurde nichts geändert.`
	}
};
