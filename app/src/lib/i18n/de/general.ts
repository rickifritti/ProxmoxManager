import { pluralOf } from '../plural.ts';

const plural = pluralOf('de');

export default {
	unknown: 'unbekannt',
	percent: (number: string) => `${number} %`,
	/** After "seit" or "vor" */
	duration: {
		days: (count: number) => `${count} Tagen`,
		hours: (count: number) => `${count} Stunden`,
		minutes: (count: number) => `${count} Minuten`,
		now: 'gerade eben'
	},
	span: {
		seconds: (count: number) => `${count} Sek.`,
		minutes: (count: number) => `${count} Min.`,
		hours: (hours: number, minutes: number) => `${hours} Std. ${minutes} Min.`
	},
	today: 'Heute',
	yesterday: 'Gestern',
	todayAt: (time: string) => `heute, ${time}`,
	yesterdayAt: (time: string) => `gestern, ${time}`,
	container: 'Container',
	vm: 'VM',
	/** The end of a list that is cut off */
	more: (count: number) => `${count} weitere`,
	services: (count: number) => plural(count, { one: '1 Dienst', other: `${count} Dienste` }),
	close: 'Schließen',
	cancel: 'Abbrechen',
	apply: 'Übernehmen',
	later: 'Später',
	original: 'Originalmeldung',
	retry: 'Erneut versuchen',
	checking: 'Wird geprüft …',
	noConnection: 'Keine Verbindung',
	errorPage: {
		title: 'Fehler',
		notFound: 'Seite nicht gefunden',
		failed: 'Es ist ein Fehler aufgetreten',
		noPage: 'Diese Seite gibt es nicht.',
		home: 'Zur Übersicht'
	},
	failure: {
		inApp: 'In der App ist ein Fehler aufgetreten.',
		badRequest: 'Ungültige Anfrage. Lade die Seite neu und versuche es noch einmal.',
		noAddress: 'Diese Adresse gibt es nicht.',
		tooLarge: 'Die Anfrage ist zu groß.',
		reload: 'Das hat nicht funktioniert. Lade die Seite neu und versuche es noch einmal.',
		offline: 'Die App ist gerade nicht erreichbar. Prüfe deine Verbindung.'
	}
};
