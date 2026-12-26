export default {
	title: 'Anmelden',
	name: 'Name',
	password: 'Passwort',
	submit: 'Anmelden',
	busy: 'Einen Moment …',
	noUser: 'Es gibt noch keinen Nutzer. Lege ihn auf dem Server an:',
	demo: 'Demo-Modus mit Beispieldaten.',
	missing: 'Gib Name und Passwort ein.',
	locked: (minutes: number) => `Zu viele Fehlversuche. Versuche es in ${minutes} Min. wieder.`,
	wrong: 'Name oder Passwort stimmt nicht.',
	/** scripts/set-password.ts, in the console */
	console: {
		password: (min: number) => `Passwort (mindestens ${min} Zeichen): `,
		again: 'Passwort wiederholen: ',
		noName: 'Der Name fehlt oder ist zu lang.',
		short: 'Das Passwort ist zu kurz.',
		long: 'Das Passwort ist zu lang.',
		common: 'Dieses Passwort ist zu bekannt und schnell erraten. Nimm ein anderes.',
		different: 'Die Passwörter sind verschieden.',
		finished: (name: string) => `Fertig. ${name} kann sich jetzt anmelden.`
	}
};
