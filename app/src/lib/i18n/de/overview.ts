import { pluralOf } from '../plural.ts';

const plural = pluralOf('de');

export default {
	title: 'Übersicht',
	status: 'Stand',
	glance: 'Auf einen Blick',
	troubled: 'Meldungen',
	nothingVisible: 'Es gibt keine Dienste, oder dem API-Token fehlt das Recht VM.Audit.',
	summary: {
		running: (count: number) => plural(count, { one: `${count} läuft`, other: `${count} laufen` }),
		starting: (count: number) => plural(count, { one: `${count} startet`, other: `${count} starten` }),
		down: (count: number) => `${count} ausgefallen`,
		unknown: (count: number) => `${count} unbekannt`,
		off: (count: number) => `${count} aus`
	},
	ring: {
		running: (count: number, all: number) => `${count} von ${all} Diensten laufen`,
		current: (count: number, all: number) => `${count} von ${all} Diensten aktuell`,
		saved: (count: number, all: number) => `${count} von ${all} Diensten gesichert`,
		of: (all: number) => `von ${all}`
	},
	facts: {
		available: 'verfügbar',
		saved: 'gesichert',
		onHost: (host: string) => `auf ${host}`,
		used: 'belegt'
	},
	bad: 'Fehler',
	warning: 'Achtung',
	mayBeOff: 'Darf aus sein',
	noBackup: 'Kein Backup nötig',
	updateHelpers: (hosts: string) => `Update Agent aktualisieren: ${hosts}`,
	showCommand: 'Befehl zum Kopieren ansehen',
	scheduled: { app: (result: string) => `Geplante Updates: ${result}`, os: (result: string) => `Geplante OS-Updates: ${result}` },
	lookAndHide: 'Ansehen und ausblenden',
	favorites: 'Favoriten',
	others: 'Weitere Dienste',
	switchedOff: 'Ausgeschaltet',
	hosts: 'Hosts',
	online: 'Online',
	offline: 'Offline',
	newVersion: {
		label: 'Neue Version',
		title: (version: string) => `ProxmoxManager ${version} ist verfügbar`,
		current: (version: string) => `Installiert ist ${version}.`,
		helpers: 'Danach auch die Update Agents aktualisieren',
		start: 'Update durchführen'
	}
};
