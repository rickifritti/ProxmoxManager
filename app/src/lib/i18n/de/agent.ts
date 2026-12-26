/** The page with the commands for the Update Agent. What it reports itself is in helper.ts. */
export default {
	title: 'Update Agent',
	about: 'Er läuft auf jedem Proxmox-Host und führt dort die Updates aus. Hier stehen die fertigen Befehle zum Kopieren.',
	values: 'Diese Werte stecken in allen Befehlen. Ändere sie nur, wenn sie nicht stimmen.',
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
	fitToken: 'So passt der Token wieder:',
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
		duration: 'Das Installieren kann bis zu 3 Minuten dauern, ohne dass etwas angezeigt wird. Fertig ist es bei „Update Agent OK“.',
		running: 'Läuft auf dem Host gerade ein Update, bricht der Befehl ab. Starte ihn danach noch einmal.',
		notices: 'Diese Seite merkt von selbst, wenn ein Agent aktuell ist.'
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
	}
};
