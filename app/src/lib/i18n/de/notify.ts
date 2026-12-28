import { pluralOf } from '../plural.ts';

const plural = pluralOf('de');

export default {
	title: 'Benachrichtigungen',
	about: 'Bei Problemen bekommst du eine Nachricht aufs Handy, auch unterwegs. Das läuft über die kostenlose App ntfy, ohne Konto.',
	demo: 'In der Demo wird nichts verschickt. Unter „Zuletzt verschickt“ siehst du, was ankäme.',
	good: {
		title: 'Gut zu wissen',
		server: 'Die Nachrichten laufen über den Server ntfy.sh. Darin stehen Namen wie „Paperless läuft nicht“, aber keine Passwörter und Logs.',
		names: 'Du kannst die Namen auch weglassen.',
		router: 'An deinem Router musst du nichts öffnen.'
	},
	/** A phone with example messages. The label is read aloud instead of it. */
	preview: { label: 'So sehen die Nachrichten auf dem Handy aus', now: 'jetzt', minutes: (count: number) => `vor ${count} Min.` },
	on: 'Einschalten',
	off: 'Ausschalten',
	setup: {
		first: 'Handy einrichten',
		another: 'Auf einem weiteren Gerät einrichten',
		load: 'App „ntfy“ laden',
		/** The links to the stores follow below */
		loadFrom: 'Kostenlos für iPhone und Android. Erlaube ihr Mitteilungen.',
		subscribe: 'Dieses Thema abonnieren',
		paste: 'In ntfy auf das Plus tippen und das Thema einfügen.',
		server: (address: string) => `Als Server trägst du ${address} ein.`,
		secret: 'Es ist geheim: Wer es kennt, kann mitlesen.',
		topic: 'Thema',
		test: 'Testen',
		testAll: 'Die Nachricht geht an alle Geräte mit diesem Thema.',
		testFirst: 'Erst danach verschickt ProxmoxManager Meldungen.',
		send: 'Testnachricht senden',
		sent: 'Verschickt. Kommt nichts an, vergleiche das Thema in ntfy.',
		pretended: 'In der Demo nur so getan.'
	},
	silent: {
		title: 'Kein Push auf dem iPhone?',
		about: 'Steht die Nachricht in ntfy, aber das iPhone bleibt still, ist das ein bekanntes Problem von ntfy. Probiere der Reihe nach:',
		switches: 'In den iPhone-Einstellungen bei ntfy „Mitteilungen“ und „Hintergrundaktualisierung“ aus- und wieder einschalten.',
		topic: 'Das Thema in ntfy löschen und neu hinzufügen.',
		blocker: 'Bei AdGuard oder Pi-hole ntfy.sh freigeben.',
		app: 'ntfy löschen und neu laden.',
		then: 'Sperre das iPhone und sende dann eine Testnachricht.'
	},
	when: 'Wann du eine Nachricht bekommst',
	kinds: {
		down: { label: 'Ausfälle', hint: 'Ein Dienst, ein Host oder Proxmox ist seit 3 Minuten nicht da' },
		backup: { label: 'Backups', hint: 'Fehlgeschlagen oder zu alt' },
		storage: { label: 'Speicher', hint: 'Ein Speicher oder die Platte eines Dienstes wird voll' },
		update: { label: 'Probleme bei Updates', hint: 'Ein Update ist fehlgeschlagen oder ein Zeitplan nicht gestartet' },
		newUpdates: { label: 'Neue Updates', hint: 'Für eine App oder das OS gibt es ein Update' },
		newVersion: { label: 'Neue Version von ProxmoxManager', hint: 'Einmal pro Version' },
		scheduleOk: { label: 'Zeitplan fertig', hint: 'Geplante Updates haben alle geklappt' }
	},
	look: 'Wie sie aussieht',
	options: {
		language: { label: 'Sprache', hint: 'Gilt für alle Geräte mit diesem Thema' },
		recovered: { label: 'Auch melden, wenn etwas behoben ist', hint: 'Sonst meldet sich jedes Problem nur einmal' },
		neutral: { label: 'Namen weglassen', hint: 'Dann steht dort nur „Ein Dienst mit Problemen“' },
		link: { label: 'Antippen öffnet ProxmoxManager', hint: 'Geht nur im Heimnetz oder mit VPN. Die Adresse dieser Seite wird dafür mitgeschickt' }
	},
	quiet: { title: 'Ruhezeit', label: 'Nachts still sein', hint: 'Was dann noch offen ist, kommt danach in einer Nachricht', from: 'Von', to: 'Bis' },
	server: { title: 'Eigener ntfy-Server', hint: 'Nur, wenn du selbst einen betreibst. Danach neu testen.', label: 'Adresse des ntfy-Servers' },
	save: 'Speichern',
	saved: 'Gespeichert.',
	log: { title: 'Zuletzt verschickt', empty: 'Noch nichts.', notSent: (reason: string) => `Nicht verschickt. ${reason}` },
	limits: { title: 'Grenzen', text: 'Fällt der Host mit ProxmoxManager aus oder zu Hause das Internet, kommt keine Nachricht.' },
	renew: 'Neues Thema erzeugen',
	confirmRenew: 'Das alte Thema bekommt dann nichts mehr. Du musst das neue in ntfy abonnieren.',
	refused: {
		language: 'Diese Sprache gibt es nicht.',
		server: 'Der Server muss so aussehen: https://ntfy.sh',
		quiet: 'Gib für die Ruhezeit zwei Uhrzeiten an, zum Beispiel 22:00 und 07:00.',
		sameTime: 'Anfang und Ende der Ruhezeit sind gleich.'
	},
	/** Why a message could not be sent */
	failed: {
		unreachable: 'Der ntfy-Server ist nicht erreichbar. Prüfe, ob ProxmoxManager ins Internet kommt.',
		tooMany: 'Der ntfy-Server nimmt gerade nichts mehr an, weil es zu viele Nachrichten waren.',
		login: 'Der ntfy-Server verlangt eine Anmeldung. Das kann ProxmoxManager nicht.',
		rejected: (status: number) => `Der ntfy-Server hat die Nachricht abgelehnt (Fehler ${status}).`,
		other: 'Beim Verschicken gab es einen unerwarteten Fehler.'
	},
	/** What arrives on the phone */
	push: {
		test: { title: 'Testnachricht', text: 'Es klappt. Ab jetzt bekommst du bei Problemen eine Nachricht.' },
		newUpdates: (count: number) => plural(count, { one: 'Ein Update ist da', other: `${count} Updates sind da` }),
		news: 'Es gibt etwas Neues',
		more: (count: number) => `und ${count} weitere`,
		fixed: { title: (problem: string) => `Behoben: ${problem}`, text: 'Alles wieder in Ordnung.' },
		noConnection: 'ProxmoxManager sieht gerade nicht, wie es deinen Diensten geht.',
		backupFailed: (service: string) => `${service}: Backup fehlgeschlagen`,
		noBackup: (service: string) => `${service}: noch kein Backup`,
		oldBackup: (service: string) => `${service}: Backup zu alt`,
		noOlderBackup: 'Ein älteres Backup hat die App nicht gefunden.',
		olderBackup: 'Ein älteres Backup hat geklappt.',
		/** Also for a new version of the app itself */
		newVersion: (name: string, version: string) => `${name} ${version} ist da`,
		installed: (version: string) => `Installiert ist ${version}.`,
		agentsToo: 'Danach brauchen auch die Update Agents ein Update.',
		osUpdate: (service: string) => `${service}: OS-Update da`,
		packages: (count: number) => plural(count, { one: '1 Paket wartet.', other: `${count} Pakete warten.` }),
		scheduleDone: 'Geplante Updates sind fertig',
		scheduleFailed: 'Geplante Updates: nicht alles hat geklappt',
		rolledBack: (service: string) => `${service}: Update hat nicht geklappt, alte Version läuft wieder`,
		/** In the list of what did not work */
		oldVersionRuns: (service: string) => `${service} (alte Version läuft wieder)`,
		notWorked: (names: string) => `Nicht geklappt: ${names}.`
	}
};
