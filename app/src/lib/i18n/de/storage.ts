export default {
	title: 'Speicher',
	status: 'Stand',
	headline: {
		low: (host: string) => `Speicher auf ${host} wird knapp`,
		unread: (hosts: string) => `Gerade nicht lesbar: ${hosts}`,
		none: 'Keine Thin-Pools gefunden',
		good: 'Genug Platz für deine Dienste'
	},
	aboutMeta: 'Es geht um die Metadaten.',
	free: (size: string) => `Noch ${size} frei.`,
	freeOn: (host: string, size: string) => `Auf ${host} noch ${size} frei.`,
	pools: 'Thin-Pools',
	offline: 'Der Host ist offline, der Füllstand ist unbekannt.',
	unreadable: 'Der Füllstand ist nicht lesbar.',
	noPool: 'Hier gibt es keinen Thin-Pool.',
	data: 'Daten',
	meta: 'Metadaten',
	freeOf: (free: string, size: string) => `${free} frei von ${size}`,
	usedOf: (used: string, size: string) => `${used} von ${size}`,
	hint: (limit: string) => `Hier liegen die Dienste. Ab ${limit} meldet sich die Übersicht. Die Prognose folgt dem Verlauf der letzten 30 Tage.`,
	others: 'Weiterer Speicher',
	allHosts: 'alle Hosts',
	unavailable: 'Gerade nicht verfügbar',
	almostFull: 'Fast voll',
	/** Read aloud for a ring */
	usedShare: (name: string, share: string) => `${name}: ${share} belegt`,
	forecast: {
		unknown: 'Für eine Prognose fehlen noch Daten.',
		steady: 'Wird in den nächsten 12 Monaten voraussichtlich nicht voll.',
		tomorrow: 'Ist voraussichtlich morgen voll, wenn es so weitergeht.',
		days: (count: number) => `In etwa ${count} Tagen voll, wenn es so weitergeht.`,
		weeks: (count: number) => `In etwa ${count} Wochen voll, wenn es so weitergeht.`,
		months: (count: number) => `In etwa ${count} Monaten voll, wenn es so weitergeht.`
	}
};
