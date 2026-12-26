export default {
	range: 'Zeitraum',
	ranges: { hour: 'Stunde', day: 'Tag', week: 'Woche' },
	cpu: 'CPU',
	ram: 'RAM',
	received: 'Empfangen',
	sent: 'Gesendet',
	noData: 'keine Daten',
	empty: 'In diesem Zeitraum gibt es keine Daten.',
	highest: (value: string) => `Höchster Wert ${value}`,
	/** Read aloud for a whole chart */
	about: (title: string, highest: string) => `${title}: Verlauf, höchster Wert ${highest}`,
	scale: (max: string) => `Skala bis ${max}`,
	table: 'Als Tabelle',
	time: 'Zeit'
};
