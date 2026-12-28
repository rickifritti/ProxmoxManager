export default {
	label: 'Hauptmenü',
	overview: 'Übersicht',
	updates: 'Updates',
	schedules: 'Zeitpläne',
	backups: 'Backups',
	tasks: 'Aufgaben',
	storage: 'Speicher',
	network: 'Netzwerk',
	settings: 'Einstellungen',
	account: 'Konto',
	report: 'Sicherheitsbericht',
	tasksRunning: (count: number) => `${count} laufen`,
	runActive: 'ein Lauf ist aktiv',
	demo: {
		label: 'Demo',
		show: 'Zeigen',
		scenarios: {
			problems: 'Mehrere Probleme',
			healthy: 'Alles läuft',
			'node-offline': 'Ein Host offline',
			unreachable: 'Proxmox nicht erreichbar',
			'no-helper': 'Ohne Update Agent',
			'old-helper': 'Update Agent veraltet',
			'wrong-token': 'Update Agent mit falschem Token'
		}
	},
	search: {
		button: 'Suchen',
		title: 'Suche',
		label: 'Dienst oder Aktion suchen',
		placeholder: 'z. B. „jelly neu“',
		/** The key that opens it. On a Mac it is ⌘K. */
		key: 'Strg K',
		results: 'Treffer',
		nothing: 'Nichts gefunden.',
		page: 'Seite',
		action: 'Aktion',
		host: 'Host',
		newTab: 'Neuer Tab',
		update: 'Update',
		updateReady: 'Update verfügbar',
		/** Other words people type for the same thing, in small letters */
		words: {
			overview: 'start startseite',
			updates: 'alle aktualisieren bulk upgrade mehrere',
			schedules: 'automatisch geplant nachts cron updates',
			backups: 'sicherung ampel snapshot vzdump',
			tasks: 'tasks protokoll log verlauf',
			storage: 'platte pool festplatte storage',
			network: 'netzplan ip adresse mac vlan bridge lan',
			settings: 'dunkel hell technik settings benachrichtigungen ntfy push handy iphone sprache language',
			report: 'pdf drucken sicherheit lücken cve report export',
			account: 'abmelden logout passwort benutzer nutzer profil 2fa zwei faktor authenticator geräte anmeldung login',
			host: 'host server proxmox netzwerk cpu ram',
			update: 'update upgrade updaten',
			start: 'an einschalten anschalten hochfahren',
			reboot: 'neustart neustarten restart reboot',
			shutdown: 'aus ausschalten ausmachen beenden shutdown',
			stop: 'aus abbrechen kill erzwingen'
		}
	}
};
