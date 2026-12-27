export default {
	title: 'Anmelden',
	name: 'Name',
	password: 'Passwort',
	submit: 'Anmelden',
	busy: 'Einen Moment …',
	noUser: 'Es gibt noch keinen Nutzer. Lege ihn auf dem Server an:',
	unused: 'Du hast ProxmoxManager hier 7 Tage nicht benutzt. Deshalb wurdest du abgemeldet.',
	demo: 'Demo-Modus mit Beispieldaten.',
	missing: 'Gib Name und Passwort ein.',
	locked: (minutes: number) => `Zu viele Fehlversuche. Versuche es in ${minutes} Min. wieder.`,
	wrong: 'Name oder Passwort stimmt nicht.',
	/** For a new password, in the console and in the app */
	rules: {
		short: 'Das Passwort ist zu kurz.',
		long: 'Das Passwort ist zu lang.',
		common: 'Dieses Passwort ist zu bekannt und schnell erraten. Nimm ein anderes.',
		different: 'Die Passwörter sind verschieden.'
	},
	/** The second step, if a second factor is set up */
	code: {
		title: 'Code eingeben',
		about: 'Öffne die Authenticator-App auf deinem Handy und gib den Code für ProxmoxManager ein.',
		label: 'Code aus der App',
		aboutRecovery: 'Gib einen der Codes ein, die du beim Einrichten gespeichert hast. Jeder gilt nur einmal.',
		recovery: 'Wiederherstellungscode',
		useRecovery: 'Handy nicht da?',
		usePhone: 'Doch den Code aus der App nehmen',
		back: 'Zurück',
		missing: 'Gib den Code ein.',
		wrong: 'Der Code stimmt nicht oder wurde schon benutzt. Warte auf den nächsten.',
		expired: 'Das hat zu lange gedauert. Melde dich noch einmal an.'
	},
	/** scripts/set-password.ts, in the console */
	console: {
		password: (min: number) => `Passwort (mindestens ${min} Zeichen): `,
		again: 'Passwort wiederholen: ',
		noName: 'Der Name fehlt oder ist zu lang.',
		factor: 'Die Zwei-Faktor-Anmeldung ist an. Ausschalten, zum Beispiel weil das Handy weg ist? [j/N] ',
		factorOff: 'Die Zwei-Faktor-Anmeldung ist jetzt aus.',
		finished: (name: string) => `Fertig. ${name} kann sich jetzt anmelden.`
	}
};
