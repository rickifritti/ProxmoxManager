import { pluralOf } from '../plural.ts';

const plural = pluralOf('de');

export default {
	title: 'Benachrichtigungen',
	about: 'Bei Problemen bekommst du eine Nachricht aufs Handy, auch unterwegs. Das geht mit der kostenlosen App ntfy ohne Konto, oder auf dem iPhone mit der App von ProxmoxManager.',
	demo: 'In der Demo wird nichts verschickt. Unter „Zuletzt verschickt“ siehst du, welche Nachrichten ankommen würden.',
	good: {
		title: 'Gut zu wissen',
		server: 'Die Nachrichten laufen über den Server ntfy.sh. Darin stehen Namen wie „Paperless läuft nicht“, aber keine Passwörter und Logs.',
		names: 'Du kannst die Namen auch weglassen.',
		router: 'An deinem Router musst du nichts freigeben.'
	},
	/** A phone with example messages. The label is read aloud instead of it. */
	preview: { label: 'So sehen die Nachrichten auf dem Handy aus', now: 'jetzt', minutes: (count: number) => `vor ${count} Min.` },
	on: 'ntfy einschalten',
	off: 'ntfy ausschalten',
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
		pretended: 'In der Demo wurde nichts verschickt.'
	},
	silent: {
		title: 'Kein Push auf dem iPhone?',
		about: 'Steht die Nachricht in ntfy, ohne dass das iPhone sie meldet, ist das ein bekanntes Problem von ntfy. Versuche der Reihe nach:',
		switches: 'In den iPhone-Einstellungen bei ntfy „Mitteilungen“ und „Hintergrundaktualisierung“ aus- und wieder einschalten.',
		topic: 'Das Thema in ntfy löschen und neu hinzufügen.',
		blocker: 'Bei AdGuard oder Pi-hole ntfy.sh freigeben.',
		app: 'ntfy löschen und neu laden.',
		then: 'Sperre das iPhone und sende dann eine Testnachricht.'
	},
	/** Messages straight to the app for the iPhone */
	phone: {
		title: 'iPhone-App',
		about: 'Die ProxmoxManager-App bekommt die Nachrichten direkt, ohne ntfy.',
		empty: 'Noch kein iPhone. Schalte sie in der App unter „Einstellungen“ > „Benachrichtigungen“ ein.',
		/** Follows `about` */
		relay: 'Sie sind verschlüsselt, nur dein iPhone kann sie lesen.',
		since: (day: string) => `Eingeschaltet: ${day}`,
		remove: 'Entfernen',
		key: {
			title: 'Schlüssel von Apple',
			about: 'Damit nimmt Apple die Nachrichten an. Du bekommst ihn von der Person, die die App veröffentlicht hat. In ihrem Entwicklerkonto steht er unter „Keys“.',
			file: 'Inhalt der Datei AuthKey_….p8',
			keyId: 'Key ID',
			teamId: 'Team ID',
			save: 'Schlüssel speichern',
			saved: (id: string) => `Schlüssel ${id} ist eingetragen.`,
			remove: 'Schlüssel entfernen',
			confirmRemove: 'Ohne den Schlüssel kommen in der iPhone-App keine Nachrichten mehr an.'
		},
		/** Instead of the texts in `key`, as soon as nobody needs one anymore */
		ownKey: {
			title: 'Eigener Schlüssel von Apple',
			about: 'Nur nötig, wenn du die App selbst mit deinem eigenen Entwicklerkonto baust. Die Nachrichten gehen dann direkt an Apple und sind dort lesbar.',
			confirmRemove: 'Eine App, die du selbst gebaut hast, bekommt dann keine Nachrichten mehr.'
		},
		refused: {
			key: 'Das ist kein Schlüssel von Apple. Kopiere den ganzen Inhalt der .p8-Datei, auch die Zeilen mit BEGIN und END.',
			ids: 'Key ID und Team ID haben je 10 Zeichen, zum Beispiel AB12CD34EF.',
			phone: 'Dieses iPhone hat keine gültige Adresse für Nachrichten geschickt.'
		},
		failed: {
			noKey: 'Auf dem Server fehlt noch der Schlüssel von Apple. Trage ihn im Browser unter „Einstellungen“ > „Benachrichtigungen“ ein.',
			nobody: 'Kein iPhone hat die Nachrichten eingeschaltet.',
			gone: 'Das iPhone nimmt keine Nachrichten mehr an. Schalte sie in der App neu ein.',
			tooMany: 'Apple nimmt vorübergehend nichts mehr an, weil es zu viele Nachrichten waren.',
			otherApp: 'Der Schlüssel von Apple gehört nicht zu dieser App.',
			key: 'Apple lehnt den Schlüssel ab. Prüfe Key ID und Team ID, und ob die Uhr des Servers stimmt.',
			rejected: (code: string) => `Apple hat die Nachricht abgelehnt (${code}).`,
			unreachable: 'Apple ist nicht erreichbar. Prüfe, ob ProxmoxManager eine Internetverbindung hat.',
			oldApp: 'Die iPhone-App ist zu alt. Aktualisiere sie und schalte die Nachrichten neu ein.',
			ownApp: 'Diese App ist selbst gebaut. Dafür braucht der Server den Schlüssel aus deinem Entwicklerkonto.',
			slower: 'Es waren zu viele Nachrichten. In einer Stunde geht es wieder.',
			noRelay: 'Der Dienst für Nachrichten an die iPhone-App ist nicht erreichbar. Prüfe, ob ProxmoxManager eine Internetverbindung hat.',
			relay: (status: number) => `Der Dienst für Nachrichten an die iPhone-App hat gerade ein Problem (Fehler ${status}).`
		}
	},
	when: 'Wann du eine Nachricht bekommst',
	kinds: {
		down: { label: 'Ausfälle', hint: 'Ein Dienst, ein Host oder Proxmox ist seit 3 Minuten ausgefallen' },
		backup: { label: 'Backups', hint: 'Fehlgeschlagen oder zu alt' },
		storage: { label: 'Speicher', hint: 'Ein Speicher oder die Platte eines Dienstes wird voll' },
		update: { label: 'Probleme bei Updates', hint: 'Ein Update ist fehlgeschlagen oder ein Zeitplan nicht gestartet' },
		newUpdates: { label: 'Neue Updates', hint: 'Für eine App oder das OS gibt es ein Update' },
		newVersion: { label: 'Neue Version von ProxmoxManager', hint: 'Einmal pro Version' },
		scheduleOk: { label: 'Zeitplan fertig', hint: 'Alle geplanten Updates waren erfolgreich' }
	},
	look: 'Wie sie aussieht',
	options: {
		language: { label: 'Sprache', hint: 'Gilt für alle Geräte' },
		recovered: { label: 'Auch melden, wenn ein Problem behoben ist', hint: 'Sonst wird jedes Problem nur einmal gemeldet' },
		neutral: { label: 'Namen weglassen', hint: 'Dann steht dort nur „Ein Dienst mit Problemen“' },
		link: { label: 'Antippen öffnet ProxmoxManager', hint: 'Funktioniert nur im Heimnetz oder mit VPN. Die Adresse dieser Seite wird dafür mitgeschickt' }
	},
	quiet: { title: 'Ruhezeit', label: 'Nachts keine Nachrichten', hint: 'Was dann noch offen ist, wird danach in einer Nachricht zusammengefasst', from: 'Von', to: 'Bis' },
	server: { title: 'Eigener ntfy-Server', hint: 'Nur, wenn du selbst einen betreibst. Danach neu testen.', label: 'Adresse des ntfy-Servers' },
	save: 'Speichern',
	saved: 'Gespeichert.',
	log: { title: 'Zuletzt verschickt', empty: 'Noch nichts.', notSent: (reason: string) => `Nicht verschickt. ${reason}`, partly: (reason: string) => `Nur ein Teil kam an. ${reason}` },
	limits: { title: 'Grenzen', text: 'Fällt der Host mit ProxmoxManager aus oder zu Hause das Internet, kommt keine Nachricht.' },
	renew: 'Neues Thema erzeugen',
	confirmRenew: 'Das alte Thema erhält dann keine Nachrichten mehr. Du musst das neue in ntfy abonnieren.',
	refused: {
		language: 'Diese Sprache gibt es nicht.',
		server: 'Der Server muss so aussehen: https://ntfy.sh',
		quiet: 'Gib für die Ruhezeit zwei Uhrzeiten an, zum Beispiel 22:00 und 07:00.',
		sameTime: 'Anfang und Ende der Ruhezeit sind gleich.'
	},
	/** Why a message could not be sent */
	failed: {
		unreachable: 'Der ntfy-Server ist nicht erreichbar. Prüfe, ob ProxmoxManager eine Internetverbindung hat.',
		tooMany: 'Der ntfy-Server nimmt vorübergehend nichts mehr an, weil es zu viele Nachrichten waren.',
		login: 'Der ntfy-Server verlangt eine Anmeldung. Das unterstützt ProxmoxManager nicht.',
		rejected: (status: number) => `Der ntfy-Server hat die Nachricht abgelehnt (Fehler ${status}).`,
		other: 'Beim Verschicken gab es einen unerwarteten Fehler.'
	},
	/** What arrives on the phone */
	push: {
		test: { title: 'Testnachricht', text: 'Die Verbindung funktioniert. Ab jetzt bekommst du bei Problemen eine Nachricht.' },
		newUpdates: (count: number) => plural(count, { one: 'Ein Update verfügbar', other: `${count} Updates verfügbar` }),
		news: 'Neue Meldungen',
		more: (count: number) => `und ${count} weitere`,
		fixed: { title: (problem: string) => `Behoben: ${problem}`, text: 'Alles wieder in Ordnung.' },
		noConnection: 'ProxmoxManager kann den Zustand deiner Dienste gerade nicht abfragen.',
		backupFailed: (service: string) => `${service}: Backup fehlgeschlagen`,
		noBackup: (service: string) => `${service}: noch kein Backup`,
		oldBackup: (service: string) => `${service}: Backup zu alt`,
		noOlderBackup: 'Ein älteres Backup hat die App nicht gefunden.',
		olderBackup: 'Ein älteres Backup war erfolgreich.',
		/** Also for a new version of the app itself */
		newVersion: (name: string, version: string) => `${name} ${version} ist verfügbar`,
		installed: (version: string) => `Installiert ist ${version}.`,
		agentsToo: 'Danach müssen auch die Update Agents aktualisiert werden.',
		osUpdate: (service: string) => `${service}: OS-Update verfügbar`,
		packages: (count: number) => plural(count, { one: '1 Paket wartet.', other: `${count} Pakete warten.` }),
		scheduleDone: 'Geplante Updates sind fertig',
		scheduleFailed: 'Geplante Updates: nicht alle erfolgreich',
		rolledBack: (service: string) => `${service}: Update fehlgeschlagen, alte Version läuft wieder`,
		/** In the list of what did not work */
		oldVersionRuns: (service: string) => `${service} (alte Version läuft wieder)`,
		notWorked: (names: string) => `Betroffen: ${names}.`
	}
};
