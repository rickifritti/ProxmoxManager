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
	firstOther: (host: string) => `Richte zuerst ${host} ein. Danach stehen hier die Befehle.`,
	fitToken: 'So passt der Token wieder:',
	tryReinstall: 'Hilft das nicht, installiere den Agent neu:',
	reinstall: 'Agent neu installieren',
	ipOf: (host: string) => `IP von ${host}`,
	inShell: (host: string) => `In Proxmox „${host}“ anklicken und „Shell“ öffnen.`,
	inShellPaste: (host: string) => `In Proxmox „${host}“ anklicken, „Shell“ öffnen und einfügen:`,
	inConsole: 'In Proxmox den Container von ProxmoxManager anklicken und „Konsole“ öffnen.',
	/** Names of the boxes with commands, read aloud */
	step: (host: string, number: number) => `${host}, Schritt ${number}`,
	stepWithToken: (host: string, number: number) => `${host}, Schritt ${number} mit eigenem Token`,
	commandFor: (host: string) => `Befehl für ${host}`,
	otherWay: 'Klappt das nicht? Token selbst einfügen',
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
		installAsks: 'Der Befehl fragt nach dem Token. Den zeigt dir oben „Token anzeigen“.',
		/** The question of ssh is always in English */
		installFetches: (address: string) =>
			`Den Token holt der Befehl von ${address}. Bei „Are you sure you want to continue connecting“ tippe „yes“. Fragt er nach einem Passwort, ist das Root-Passwort von ${address} gemeint.`,
		register: 'Host in ProxmoxManager eintragen',
		registerAsks: 'Der Befehl fragt nach dem Token. Füge ihn dort ein und drücke Enter.',
		showToken: 'Token anzeigen und kopieren',
		showTokenHint: 'Er ist geheim. Du brauchst ihn nur für den nächsten Schritt.',
		/** Printed by the command in the shell */
		wrongToken: 'Das ist nicht der Token. Es wurde nichts geändert.'
	},
	token: {
		open: 'Token anzeigen',
		title: 'Token des Update Agents',
		label: 'Token',
		use: 'Füge ihn nur in die Shell deiner Proxmox-Hosts ein. Alle Hosts nutzen denselben.',
		closes: (seconds: number) => `Das Fenster schließt sich in ${seconds} s.`,
		secret: 'Er ist geheim. Gib deshalb noch einmal dein Passwort für ProxmoxManager ein.',
		password: 'Passwort',
		show: 'Anzeigen',
		failed: 'Das hat nicht geklappt. Versuche es noch einmal.',
		noPassword: 'Gib dein Passwort ein.',
		wrongPassword: 'Das Passwort stimmt nicht.',
		none: 'Es ist noch kein Update Agent eingetragen.'
	}
};
