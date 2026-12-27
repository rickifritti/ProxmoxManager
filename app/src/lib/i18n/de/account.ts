export default {
	title: 'Konto',
	state: { on: 'Anmeldung mit Passwort und Code vom Handy', off: 'Anmeldung nur mit Passwort' },
	signedInAs: 'Angemeldet als',
	signOut: 'Abmelden',
	currentPassword: 'Jetziges Passwort',
	failed: 'Das hat nicht geklappt. Versuche es noch einmal.',
	noPassword: 'Gib dein jetziges Passwort ein.',
	wrongPassword: 'Das jetzige Passwort stimmt nicht.',
	password: {
		title: 'Passwort',
		about: 'Wenn du es änderst, werden alle anderen Geräte abgemeldet.',
		open: 'Passwort ändern',
		next: 'Neues Passwort',
		hint: (min: number) => `Mindestens ${min} Zeichen`,
		again: 'Neues Passwort wiederholen',
		save: 'Ändern',
		same: 'Das ist dein jetziges Passwort. Nimm ein anderes.',
		done: 'Das Passwort ist geändert. Alle anderen Geräte sind abgemeldet.'
	},
	factor: {
		title: 'Zwei-Faktor-Anmeldung',
		about: 'Nach dem Passwort fragt die App noch nach einem Code von deinem Handy. Wer nur dein Passwort kennt, kommt dann nicht hinein.',
		apps: 'Das geht mit jeder Authenticator-App, zum Beispiel Apple Passwörter, Google Authenticator, Aegis oder 2FAS.',
		since: (date: string) => `An seit ${date}`,
		codesLeft: (count: number) => (count === 1 ? 'Noch 1 Wiederherstellungscode' : `Noch ${count} Wiederherstellungscodes`),
		noCodes: 'Keine Wiederherstellungscodes mehr. Erstelle neue, sonst hilft ohne Handy nur noch die Konsole des Containers.',
		setUp: 'Einrichten',
		renew: 'Neue Wiederherstellungscodes',
		off: 'Ausschalten',
		setup: {
			title: 'Zwei-Faktor-Anmeldung einrichten',
			password: 'Gib zuerst dein jetziges Passwort ein.',
			next: 'Weiter',
			scan: 'Scanne den Code mit der Authenticator-App auf deinem Handy.',
			qr: 'QR-Code für die Authenticator-App',
			here: 'In einer App auf diesem Gerät öffnen',
			byHand: 'Schlüssel von Hand eintippen',
			key: 'Schlüssel',
			enter: 'Gib dann den Code ein, den die App anzeigt',
			finish: 'Einschalten',
			wrong: 'Der Code stimmt nicht. Klappt es auch mit dem nächsten nicht, geht vielleicht die Uhr des Proxmox-Hosts oder des Handys falsch.',
			expired: 'Das hat zu lange gedauert. Schließe das Fenster und fang noch einmal an.',
			already: 'Die Zwei-Faktor-Anmeldung ist schon an. Lade die Seite neu.'
		},
		codes: {
			title: 'Wiederherstellungscodes',
			on: 'Die Zwei-Faktor-Anmeldung ist an.',
			about: 'Ist das Handy weg, kommst du mit diesen Codes trotzdem hinein. Jeder gilt nur einmal. Sie werden nur jetzt angezeigt. Bewahre sie nicht auf dem Handy auf.',
			saved: 'Ich habe sie gespeichert'
		},
		renewing: { title: 'Neue Wiederherstellungscodes', about: 'Die alten Codes gelten danach nicht mehr.', submit: 'Erstellen' },
		turningOff: { title: 'Zwei-Faktor-Anmeldung ausschalten', about: 'Danach reicht zum Anmelden wieder dein Passwort.', submit: 'Ausschalten' },
		code: 'Code aus der App oder ein Wiederherstellungscode',
		notOn: 'Die Zwei-Faktor-Anmeldung ist nicht an. Lade die Seite neu.'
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
