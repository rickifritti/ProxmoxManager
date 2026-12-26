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
	wrong: 'Name oder Passwort stimmt nicht.'
};
