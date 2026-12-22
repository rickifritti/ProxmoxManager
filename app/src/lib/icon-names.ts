/** Icons that can be chosen for a service. The components are mapped in ServiceIcon.svelte. */
export const iconLabels = {
	box: 'Allgemein',
	monitor: 'Computer',
	home: 'Zuhause',
	film: 'Filme',
	music: 'Musik',
	image: 'Fotos',
	book: 'Bücher',
	file: 'Dokumente',
	folder: 'Dateien',
	cloud: 'Cloud',
	database: 'Datenbank',
	drive: 'Speicher',
	shield: 'Schutz',
	key: 'Passwörter',
	globe: 'Web',
	network: 'Netzwerk',
	chart: 'Auswertung',
	activity: 'Überwachung',
	code: 'Entwicklung',
	utensils: 'Rezepte',
	rss: 'Nachrichten',
	mail: 'E-Mail',
	chat: 'Chat',
	camera: 'Kamera',
	printer: 'Drucker',
	download: 'Downloads',
	game: 'Spiele',
	bot: 'KI',
	flask: 'Test',
	calendar: 'Kalender'
} as const;

export type IconName = keyof typeof iconLabels;

export const isIconName = (value: unknown): value is IconName =>
	typeof value === 'string' && Object.hasOwn(iconLabels, value);
