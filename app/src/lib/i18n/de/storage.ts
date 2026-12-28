export default {
	title: 'Speicher',
	status: 'Stand',
	headline: {
		low: (host: string) => `Speicher auf ${host} wird knapp`,
		unread: (hosts: string) => `Gerade nicht lesbar: ${hosts}`,
		none: 'Keine Thin-Pools gefunden',
		good: 'Genug Speicherplatz für deine Dienste'
	},
	aboutMeta: 'Betrifft die Metadaten.',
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
	hint: (limit: string) => `Hier liegen die Dienste. Ab ${limit} erscheint eine Meldung in der Übersicht. Die Prognose folgt dem Verlauf der letzten 30 Tage.`,
	others: 'Weiterer Speicher',
	allHosts: 'alle Hosts',
	unavailable: 'Gerade nicht verfügbar',
	almostFull: 'Fast voll',
	/** Read aloud for a ring */
	usedShare: (name: string, share: string) => `${name}: ${share} belegt`,
	forecast: {
		unknown: 'Für eine Prognose fehlen noch Daten.',
		steady: 'Reicht noch länger als ein Jahr.',
		tomorrow: 'Voraussichtlich morgen voll.',
		days: (count: number) => `Voraussichtlich in etwa ${count} Tagen voll.`,
		weeks: (count: number) => `Voraussichtlich in etwa ${count} Wochen voll.`,
		months: (count: number) => `Voraussichtlich in etwa ${count} Monaten voll.`
	}
};
