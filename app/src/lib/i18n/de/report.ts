import { pluralOf } from '../plural.ts';

const plural = pluralOf('de');

/** The security report, made for printing */
export default {
	title: 'Sicherheitsbericht',
	hint: 'Lücken, Updates und Backups auf wenigen Seiten, auch als PDF',
	save: 'Als PDF speichern',
	saveHint: 'Es öffnet sich das Druckfenster. Dort wählst du „Als PDF speichern“.',
	private: 'Der Bericht zeigt, wo du angreifbar bist. Gib ihn nur an Leute weiter, denen du vertraust. IP-Adressen stehen nicht darin.',
	checking: 'Die Prüfung läuft noch. Warte kurz, dann ist der Bericht vollständig.',
	incomplete: 'Dieser Bericht ist unvollständig. Beim Speichern lief die Prüfung noch.',
	confidential: 'Vertraulich',
	number: (index: number) => `F-${String(index).padStart(2, '0')}`,
	facts: {
		asOf: 'Stand', scope: 'Umfang', sources: 'Quellen', kind: 'Art',
		scopeText: (hosts: number, containers: number, vms: number) => `${plural(hosts, { one: '1 Proxmox-Host', other: `${hosts} Proxmox-Hosts` })}, ${containers} Container, ${plural(vms, { one: '1 VM', other: `${vms} VMs` })}`,
		sourcesText: (holes: boolean) => `Proxmox, Update Agent${holes ? ', OSV.dev, Sicherheitsmeldungen auf GitHub, Liste ausgenutzter Lücken der CISA' : ''}`,
		kindText: 'Automatische Momentaufnahme, keine unabhängige Prüfung'
	},
	summary: {
		title: 'Ergebnis',
		open: (count: number, urgent: number) => `${plural(count, { one: 'Ein Punkt ist offen', other: `${count} Punkte sind offen` })}${urgent > 0 ? `, ${urgent} davon dringend` : ''}.`,
		good: 'Nichts offen, soweit die App es weiß.',
		limits: 'Was die App nicht weiß, steht in Abschnitt 5.',
		spread: 'Lücken nach Schweregrad (CVSS)'
	},
	tones: { bad: 'Dringend', warn: 'Offen', good: 'In Ordnung', unknown: 'Unbekannt' },
	/** Instead of the numbers, if no vulnerability can be listed */
	noHoles: {
		holesNone: 'keine offen',
		holesPartly: 'teils unbekannt',
		holesUnavailable: 'nicht abrufbar',
		holesChecking: 'wird geprüft',
		notAsked: 'nicht abgefragt'
	},
	findings: {
		title: 'Feststellungen',
		none: 'Die App hat keine offenen Punkte gefunden.',
		affected: 'Betroffen',
		action: 'Empfehlung',
		refs: 'Lücken',
		exploited: { title: (count: number) => plural(count, { one: 'Auf einem System gibt es Lücken, die schon ausgenutzt werden', other: `Auf ${count} Systemen gibt es Lücken, die schon ausgenutzt werden` }), action: 'Hier zuerst die Updates installieren.' },
		/** `more`: others have been named before */
		security: { title: (count: number, more: boolean) => plural(count, { one: `Auf ${more ? 'einem weiteren' : 'einem'} System warten Sicherheitsupdates`, other: `Auf ${count} ${more ? 'weiteren ' : ''}Systemen warten Sicherheitsupdates` }), action: 'Die OS-Updates installieren.' },
		apps: { title: (count: number, more: boolean) => plural(count, { one: `Bei einer ${more ? 'weiteren ' : ''}App schließt ein Update bekannte Lücken`, other: `Bei ${count} ${more ? 'weiteren ' : ''}Apps schließt ein Update bekannte Lücken` }), action: 'Die App-Updates installieren.' },
		backupBad: { title: (count: number) => plural(count, { one: 'Bei einem Dienst fehlt ein Backup, oder es ist gescheitert', other: `Bei ${count} Diensten fehlt ein Backup, oder es ist gescheitert` }), action: 'Den Grund unter „Backups“ ansehen und ein neues Backup machen.' },
		backupOld: { title: (count: number) => plural(count, { one: 'Bei einem Dienst ist das Backup zu alt oder fehlt', other: `Bei ${count} Diensten ist das Backup zu alt oder fehlt` }), action: 'Ein neues Backup machen und den Backup-Job in Proxmox ansehen.' },
		restart: { title: 'Ein neuer Kernel ist installiert, läuft aber noch nicht', action: 'Den Host neu starten.' },
		agentOld: { title: 'Der Update Agent ist veraltet', action: 'Aktualisieren. Den Befehl zeigt „Einstellungen“ > „Update Agent“.' },
		agentProblem: { title: 'Der Update Agent meldet ein Problem', action: 'Den Grund zeigt „Einstellungen“ > „Update Agent“.' },
		agentMissing: { title: 'Der Update Agent fehlt', action: 'Einrichten. Ohne ihn weiß die App dort nicht, welche Updates warten.' },
		version: { title: (version: string) => `Undryx Server ${version} ist verfügbar`, action: 'Das Update auf der Startseite starten.' },
		factor: { title: 'Die Zwei-Faktor-Anmeldung ist aus', action: 'Im Konto einschalten. Sonst genügt das Passwort, um hineinzukommen.' },
		key: { title: 'Der API-Schlüssel darf mehr, als die App braucht', action: (privileges: string) => `Diese Rechte entziehen: ${privileges}` }
	},
	areas: {
		title: 'Übersicht nach Bereich', area: 'Bereich', state: 'Stand', rating: 'Bewertung', finding: 'Siehe',
		names: { exploited: 'Ausgenutzte Lücken', security: 'Sicherheitsupdates', apps: 'Lücken in Apps', restart: 'Neustart der Hosts', backups: 'Backups', agent: 'Update Agent', version: 'Version der App', factor: 'Anmeldung an der App', key: 'API-Schlüssel' },
		exploited: (count: number) => plural(count, { one: '1 Lücke wird schon ausgenutzt', other: `${count} Lücken werden schon ausgenutzt` }),
		exploitedNone: 'Keine bekannt', exploitedPartly: 'Keine gefunden, aber nicht alles bekannt',
		security: (packages: number, systems: number) => `${plural(packages, { one: '1 Paket wartet', other: `${packages} Pakete warten` })} auf ${plural(systems, { one: '1 System', other: `${systems} Systemen` })}`,
		apps: (holes: number, apps: number) => `Updates schließen ${plural(holes, { one: '1 Lücke', other: `${holes} Lücken` })} in ${plural(apps, { one: '1 App', other: `${apps} Apps` })}`,
		appsNone: 'Keine bekannt', appsPartly: 'Keine gefunden, aber nicht alles bekannt',
		securityNone: 'Keine warten', securityPartly: 'Keine gefunden, aber nicht alle Systeme bekannt',
		restart: (hosts: string) => `Nötig: ${hosts}`, restartNone: 'Nicht nötig', restartPartly: 'Nicht von allen Hosts bekannt',
		backups: (good: number, all: number) => `${good} von ${all} Diensten gesichert`,
		agent: (current: number, all: number) => `Auf ${current} von ${all} Hosts aktuell`,
		newest: (version: string) => `${version}, aktuell`, unchecked: (version: string) => `${version}, länger nicht geprüft`, newer: (version: string, newer: string) => `${version}, neu ist ${newer}`,
		factorOn: 'Passwort und Code vom Handy', factorOff: 'Nur Passwort',
		keyFits: 'Hat nur die nötigen Rechte', keyMore: 'Hat mehr Rechte als nötig'
	},
	systems: {
		title: 'Systeme mit wartenden Updates',
		name: 'System',
		waiting: 'Wartet',
		holes: 'Lücken, die das schließt',
		kinds: { container: 'Container', own: 'Container der App', host: 'Proxmox-Host' },
		packages: (count: number, security: number) => `${plural(count, { one: '1 Paket', other: `${count} Pakete` })}${security > 0 ? `, davon ${security} für die Sicherheit` : ''}`,
		count: (count: number) => plural(count, { one: '1 Lücke', other: `${count} Lücken` }),
		exploited: (count: number) => `${count} schon ausgenutzt`,
		noHoles: 'keine bekannt',
		partly: (count: number) => `bei ${plural(count, { one: '1 Paket', other: `${count} Paketen` })} unbekannt`,
		notAsked: 'nicht abgefragt',
		checking: 'wird geprüft',
		unknown: 'unbekannt',
		current: (count: number, systems: string) => `${plural(count, { one: 'Aktuell ist 1 System', other: `Aktuell sind ${count} Systeme` })}: ${systems}`,
		none: 'Nirgends warten Updates, soweit die App es weiß.'
	},
	apps: {
		title: 'Wartende App-Updates', none: 'Keine, soweit die App es weiß.',
		notAsked: 'Ob sie Lücken schließen, wurde nicht abgefragt.',
		checking: 'Lücken werden geprüft',
		unknown: 'Unbekannt, ob das Lücken schließt',
		unclear: (count: number) => plural(count, { one: '1 Meldung ist unklar', other: `${count} Meldungen sind unklar` })
	},
	backups: {
		title: 'Backups',
		good: (good: number, all: number) => `${good} von ${all} Diensten sind gesichert.`,
		new: (services: string) => `Neu angelegt und noch ohne Backup: ${services}`,
		exempt: (services: string) => `Ohne Backup gewollt: ${services}`
	},
	list: {
		title: 'Anhang: Lücken im Einzelnen',
		about: 'Die wartenden Updates von OS und Apps schließen sie. Jede steht nur einmal hier, auch wenn mehrere Systeme sie haben.',
		id: 'Lücke',
		score: 'Score',
		packages: 'Paket oder App',
		systems: 'Systeme',
		exploited: 'schon ausgenutzt'
	},
	unknown: {
		title: 'Was dieser Bericht nicht weiß',
		expertOff: 'Welche Lücken die Updates schließen. Dafür muss die Profi-Ansicht in den Einstellungen an sein.',
		systems: (systems: string) => `Ob hier OS-Updates warten: ${systems}`,
		vms: (services: string) => `Was in den VMs wartet: ${services}`,
		others: (services: string) => `Was in Containern ohne Debian oder Ubuntu wartet: ${services}`,
		holes: (systems: string) => `Bei einem Teil der Pakete, welche Lücken sie schließen: ${systems}`,
		apps: (services: string) => `Welche Lücken diese App-Updates schließen, zumindest teilweise: ${services}`,
		offline: 'Ob es weitere Lücken gibt. Nicht alles ließ sich abfragen.',
		exploited: 'Ob Lücken schon ausgenutzt werden. Die Liste dazu ließ sich nicht abrufen.',
		version: 'Ob es eine neuere Version von Undryx Server gibt. GitHub war länger nicht erreichbar.',
		backups: (services: string) => `Ob diese Dienste gesichert sind: ${services}`,
		logs: (hosts: string) => `Was in den Protokollen von ${hosts} steht. Die Angaben zu Backups können veraltet sein.`,
		always: ['Lücken, für die es noch kein Update gibt', 'Ob Backups sich wirklich zurückspielen lassen', 'Offene Ports, Firewall-Regeln, Passwörter und Einstellungen deiner Dienste']
	},
	madeWith: (version: string | null) => `Erstellt mit Undryx Server${version ? ` ${version}` : ''}. Der Bericht ist eine Momentaufnahme und keine unabhängige Prüfung.`
};
