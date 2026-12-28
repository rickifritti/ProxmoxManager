export default {
	title: 'Konto',
	state: { on: 'Anmeldung mit Passwort und Code vom Handy', off: 'Anmeldung nur mit Passwort' },
	signedInAs: 'Angemeldet als',
	signOut: 'Abmelden',
	currentPassword: 'Aktuelles Passwort',
	failed: 'Das hat nicht funktioniert. Versuche es noch einmal.',
	noPassword: 'Gib dein aktuelles Passwort ein.',
	wrongPassword: 'Das aktuelle Passwort ist falsch.',
	password: {
		title: 'Passwort',
		about: 'Wenn du es änderst, werden alle anderen Geräte abgemeldet.',
		open: 'Passwort ändern',
		next: 'Neues Passwort',
		hint: (min: number) => `Mindestens ${min} Zeichen`,
		again: 'Neues Passwort wiederholen',
		save: 'Ändern',
		same: 'Das ist dein aktuelles Passwort. Wähle ein anderes.',
		done: 'Das Passwort ist geändert. Alle anderen Geräte sind abgemeldet.'
	},
	factor: {
		title: 'Zwei-Faktor-Anmeldung',
		about: 'Nach dem Passwort fragt die App noch nach einem Code von deinem Handy. Wer nur dein Passwort kennt, kann sich dann nicht anmelden.',
		apps: 'Geeignet ist jede Authenticator-App, zum Beispiel Apple Passwörter, Google Authenticator, Aegis oder 2FAS.',
		since: (date: string) => `Aktiv seit ${date}`,
		codesLeft: (count: number) => (count === 1 ? 'Noch 1 Wiederherstellungscode' : `Noch ${count} Wiederherstellungscodes`),
		noCodes: 'Keine Wiederherstellungscodes mehr. Erstelle neue. Sonst lässt sich der Zugang ohne Handy nur in der Konsole des Containers wiederherstellen.',
		setUp: 'Einrichten',
		renew: 'Neue Wiederherstellungscodes',
		off: 'Ausschalten',
		setup: {
			title: 'Zwei-Faktor-Anmeldung einrichten',
			password: 'Gib zuerst dein aktuelles Passwort ein.',
			next: 'Weiter',
			scan: 'Scanne den Code mit der Authenticator-App auf deinem Handy.',
			qr: 'QR-Code für die Authenticator-App',
			here: 'In einer App auf diesem Gerät öffnen',
			byHand: 'Schlüssel manuell eingeben',
			key: 'Schlüssel',
			enter: 'Gib dann den Code ein, den die App anzeigt',
			finish: 'Einschalten',
			wrong: 'Der Code stimmt nicht. Wird auch der nächste abgelehnt, geht vielleicht die Uhr des Proxmox-Hosts oder des Handys falsch.',
			expired: 'Das hat zu lange gedauert. Schließe das Fenster und beginne noch einmal.',
			already: 'Die Zwei-Faktor-Anmeldung ist bereits eingeschaltet. Lade die Seite neu.'
		},
		codes: {
			title: 'Wiederherstellungscodes',
			on: 'Die Zwei-Faktor-Anmeldung ist eingeschaltet.',
			about: 'Hast du keinen Zugriff auf dein Handy, meldest du dich mit einem dieser Codes an. Jeder gilt nur einmal. Sie werden nur jetzt angezeigt. Bewahre sie nicht auf dem Handy auf.',
			saved: 'Ich habe sie gespeichert'
		},
		renewing: { title: 'Neue Wiederherstellungscodes', about: 'Die alten Codes gelten danach nicht mehr.', submit: 'Erstellen' },
		turningOff: { title: 'Zwei-Faktor-Anmeldung ausschalten', about: 'Danach reicht zum Anmelden wieder dein Passwort.', submit: 'Ausschalten' },
		code: 'Code aus der App oder ein Wiederherstellungscode',
		notOn: 'Die Zwei-Faktor-Anmeldung ist nicht eingeschaltet. Lade die Seite neu.'
	},
	devices: {
		title: 'Angemeldete Geräte',
		about: 'Eine Anmeldung gilt 30 Tage. Benutzt du ein Gerät 7 Tage lang nicht, wird es schon vorher abgemeldet. Eine offene Seite allein zählt nicht als Benutzen.',
		unknown: 'Unbekanntes Gerät',
		current: 'Dieses Gerät',
		seen: (moment: string) => `Zuletzt aktiv: ${moment}`,
		since: (moment: string) => `Angemeldet: ${moment}`,
		end: 'Abmelden',
		endNamed: (device: string) => `${device} abmelden`,
		endOthers: 'Alle anderen Geräte abmelden',
		ended: (count: number) => (count === 1 ? '1 Gerät ist abgemeldet.' : `${count} Geräte sind abgemeldet.`)
	}
};
