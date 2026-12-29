/** The page with the commands for the Update Agent. What it reports itself is in helper.ts. */
export default {
	title: 'Update Agent',
	about: 'Er läuft auf jedem Proxmox-Host und führt dort die Updates aus. Hier stehen die fertigen Befehle zum Kopieren.',
	values: 'Diese Werte sind in allen Befehlen enthalten. Ändere sie nur, wenn sie nicht stimmen.',
	ip: 'IP',
	vmid: 'VMID des Containers',
	/** What the user types if the app does not run in a container. In small letters. */
	noVmid: 'keine',
	hosts: 'Hosts',
	states: {
		current: 'Aktuell',
		outdated: 'Update nötig',
		missing: 'Nicht eingerichtet',
		problem: 'Problem',
		offline: 'Host ist offline',
		checking: 'Wird geprüft …',
		unknown: 'Verbunden, Stand unbekannt'
	},
	fitToken: 'So stimmt der Token wieder überein:',
	tryReinstall: 'Hilft das nicht, installiere den Agent neu:',
	reinstall: 'Agent neu installieren',
	ipOf: (host: string) => `IP von ${host}`,
	inShell: (host: string) => `In Proxmox „${host}“ anklicken und „Shell“ öffnen.`,
	inShellPaste: (host: string) => `In Proxmox „${host}“ anklicken, „Shell“ öffnen und einfügen:`,
	inConsole: 'In Proxmox den Container von ProxmoxManager anklicken und „Konsole“ öffnen.',
	/** Names of the boxes with commands, read aloud */
	step: (host: string, number: number) => `${host}, Schritt ${number}`,
	commandFor: (host: string) => `Befehl für ${host}`,
	good: {
		title: 'Gut zu wissen',
		/** "Update Agent OK" is what the installer says at the end */
		duration: 'Das Installieren kann bis zu 3 Minuten dauern, ohne dass etwas angezeigt wird. Abgeschlossen ist es mit der Meldung „Update Agent OK“.',
		running: 'Läuft auf dem Host gerade ein Update, bricht der Befehl ab. Starte ihn danach noch einmal.',
		notices: 'Diese Seite erkennt automatisch, wenn ein Agent aktuell ist.'
	},
	wrong: {
		host: 'Der Name des Hosts enthält unerwartete Zeichen.',
		appIp: 'Trage oben die IP von ProxmoxManager ein, zum Beispiel 192.168.1.50.',
		vmid: 'Trage oben die VMID von ProxmoxManager ein, zum Beispiel 150.',
		hostIp: (host: string) => `Trage die IP von ${host} ein, zum Beispiel 192.168.1.11.`
	},
	steps: {
		install: 'Agent installieren',
		showsToken: 'Am Ende zeigt der Befehl den Token dieses Hosts. Kopiere ihn für Schritt 2. Er ist geheim.',
		renew: 'Neuen Token erzeugen',
		register: 'Host in ProxmoxManager eintragen',
		registerAsks: 'Der Befehl fragt nach dem Token. Füge ihn dort ein und drücke Enter.'
	},
	/** Folded out below a host that already works */
	token: {
		own: 'Eigenen Token einrichten',
		ownAbout: 'Dieser Host hat noch denselben Token wie ein anderer. Mit einem eigenen betrifft es nur einen Host, falls ein Token in falsche Hände gerät.',
		renew: 'Token erneuern',
		renewAbout: 'Nur nötig, wenn jemand den Token gesehen haben könnte.',
		between: 'Zwischen Schritt 1 und 2 steht der Host hier kurz als „Problem“.'
	},
	/** The info button. The commands are in agent-rights.ts. */
	rights: {
		title: 'Was darf der Agent?',
		root: 'Er läuft als root und könnte damit technisch alles auf dem Host. Die Grenzen hier setzt sein eigenes Programm, nicht Proxmox. Aufträge nimmt er nur von dieser App an.',
		doesTitle: 'Das macht er',
		does: {
			apps: 'Apps in Containern aktualisieren. Dafür startet er den Befehl „update“, den der Container mitbringt.',
			system: 'Pakete in Containern mit Debian oder Ubuntu aktualisieren',
			restart: 'Einen Container nach einem OS-Update neu starten, wenn es nötig ist',
			snapshot: 'Vor einem Update einen Snapshot anlegen',
			backup: 'Oder ein Backup. Ältere Backups bleiben dabei erhalten.',
			rollback: 'Auf einen Snapshot zurückrollen, den er selbst angelegt hat',
			cleanup: 'Seine eigenen alten Snapshots löschen'
		},
		readsTitle: 'Das liest er',
		reads: {
			waiting: 'Wartende Updates in Containern. Dafür lädt er dort die Paketlisten neu.',
			versions: 'Welche App in welcher Version im Container installiert ist',
			crashed: 'Ob Dienste im Container abgestürzt sind, vor und nach einem Update',
			host: 'Wartende Updates auf dem Host',
			log: 'Die letzten 200 Log-Zeilen eines Containers, wenn du sie öffnest',
			containers: 'Welche Container es gibt, ihre Einstellungen und Snapshots',
			storage: 'Den freien Speicher',
			backups: 'Von welchen Diensten es Backup-Dateien gibt und von wann. Ihren Inhalt liest er nicht.'
		},
		neverTitle: 'Das macht er nicht',
		never: [
			'Freie Befehle annehmen',
			'Auf dem Host etwas installieren',
			'Backups oder deine eigenen Snapshots löschen',
			'Den Container von ProxmoxManager verändern'
		],
		key: {
			title: 'Der API-Schlüssel der App',
			about: 'Damit fragt die App Proxmox direkt, ohne den Agent. Diese Grenzen setzt Proxmox selbst.',
			used: {
				'VM.Audit': 'Container und VMs ansehen',
				'Sys.Audit': 'Hosts, Aufgaben und ihre Protokolle ansehen',
				'Datastore.Audit': 'Speicher ansehen',
				'VM.PowerMgmt': 'Container und VMs starten, stoppen und neu starten',
				'SDN.Audit': 'Bridges ansehen'
			},
			more: 'Der Schlüssel hat weitere Rechte, die die App nicht benötigt:',
			unknown: 'Die Rechte ließen sich gerade nicht abfragen.'
		}
	}
};
