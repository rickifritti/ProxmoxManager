export default {
	title: 'Anmelden',
	slogan: 'Deine Absturzsicherung bei Updates',
	name: 'Name',
	password: 'Passwort',
	submit: 'Anmelden',
	busy: 'Einen Moment …',
	noUser: 'Es gibt noch keinen Nutzer. Lege ihn auf dem Server an:',
	again: 'Melde dich noch einmal an.',
	unused: 'Du hast Undryx Server hier 7 Tage nicht benutzt. Deshalb wurdest du abgemeldet.',
	demo: 'Demo-Modus mit Beispieldaten.',
	missing: 'Gib Name und Passwort ein.',
	locked: (minutes: number) => `Zu viele Fehlversuche. Versuche es in ${minutes} Min. wieder.`,
	wrong: 'Name oder Passwort stimmt nicht.',
	/** For a new password, in the console and in the app */
	rules: {
		short: 'Das Passwort ist zu kurz.',
		long: 'Das Passwort ist zu lang.',
		common: 'Dieses Passwort ist weit verbreitet und leicht zu erraten. Wähle ein anderes.',
		different: 'Die Passwörter sind verschieden.'
	},
	/** The second step, if a second factor is set up */
	code: {
		title: 'Code eingeben',
		about: 'Öffne die Authenticator-App auf deinem Handy und gib den Code für Undryx Server ein. Ältere Einträge heißen dort noch ProxmoxManager.',
		label: 'Code aus der App',
		aboutRecovery: 'Gib einen der Codes ein, die du beim Einrichten gespeichert hast. Jeder gilt nur einmal.',
		recovery: 'Wiederherstellungscode',
		useRecovery: 'Kein Zugriff auf das Handy?',
		usePhone: 'Code aus der App verwenden',
		back: 'Zurück',
		missing: 'Gib den Code ein.',
		wrong: 'Der Code stimmt nicht oder wurde bereits verwendet. Warte auf den nächsten.',
		expired: 'Das hat zu lange gedauert. Melde dich noch einmal an.'
	},
	/** scripts/set-password.ts, in the console */
	console: {
		password: (min: number) => `Passwort (mindestens ${min} Zeichen): `,
		again: 'Passwort wiederholen: ',
		noName: 'Der Name fehlt oder ist zu lang.',
		factor: 'Die Zwei-Faktor-Anmeldung ist eingeschaltet. Ausschalten, zum Beispiel weil das Handy fehlt? [j/N] ',
		factorOff: 'Die Zwei-Faktor-Anmeldung ist jetzt ausgeschaltet.',
		finished: (name: string) => `Fertig. ${name} kann sich jetzt anmelden.`
	}
};
