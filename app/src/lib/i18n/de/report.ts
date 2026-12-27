import { pluralOf } from '../plural.ts';

const plural = pluralOf('de');

/** The security report, made for printing */
export default {
	title: 'Sicherheitsbericht',
	hint: 'Lücken, Updates und Backups auf wenigen Seiten, auch als PDF',
	about: 'Was die App gerade über die Sicherheit deines Clusters weiß.',
	save: 'Als PDF speichern',
	saveHint: 'Es öffnet sich das Druckfenster. Dort wählst du „Als PDF speichern“.',
	private: 'Der Bericht zeigt, wo du angreifbar bist. Gib ihn nur an Leute weiter, denen du vertraust. IP-Adressen stehen nicht darin.',
	checking: 'Die App sieht noch nach. Warte kurz, dann ist der Bericht vollständig.',
	incomplete: 'Dieser Bericht ist unvollständig. Beim Speichern hat die App noch nachgesehen.',
	asOf: (moment: string) => `Stand: ${moment}`,
	headline: {
		open: (count: number) => plural(count, { one: 'Ein Punkt ist offen', other: `${count} Punkte sind offen` }),
		good: 'Nichts offen',
		but: 'Was die App nicht weiß, steht unter „Was dieser Bericht nicht weiß“.'
	},
	tiles: {
		holes: 'Bekannte Lücken',
		holesNone: 'keine offen',
		holesExploited: (count: number) => `${count} schon ausgenutzt`,
		holesOpen: 'mit Update zu schließen',
		holesPartly: 'teils unbekannt',
		holesUnavailable: 'nicht abrufbar',
		holesChecking: 'wird geprüft',
		exploitedUnknown: 'ob ausgenutzt, ist unbekannt',
		notAsked: 'nicht abgefragt',
		security: 'Sicherheitsupdates',
		securityOn: (count: number) => plural(count, { one: 'auf 1 System', other: `auf ${count} Systemen` }),
		backups: 'Backups',
		backedUp: 'gesichert',
		signIn: 'Anmeldung',
		factorOn: '2 Faktoren',
		factorOff: '1 Faktor',
		factorOnText: 'Passwort und Code',
		factorOffText: 'nur Passwort'
	},
	findings: {
		title: 'Was offen ist',
		none: 'Die App hat nichts gefunden, das dich braucht.',
		exploited: {
			title: (count: number) => plural(count, { one: 'Auf einem System gibt es Lücken, die schon ausgenutzt werden', other: `Auf ${count} Systemen gibt es Lücken, die schon ausgenutzt werden` }),
			text: (systems: string) => `${systems}. Aktualisiere hier zuerst.`
		},
		/** `more`: others have been named before */
		security: { title: (count: number, more: boolean) => plural(count, { one: `Auf ${more ? 'einem weiteren' : 'einem'} System warten Sicherheitsupdates`, other: `Auf ${count} ${more ? 'weiteren ' : ''}Systemen warten Sicherheitsupdates` }) },
		backupBad: (count: number) => plural(count, { one: 'Bei einem Dienst fehlt ein Backup, oder es ist gescheitert', other: `Bei ${count} Diensten fehlt ein Backup, oder es ist gescheitert` }),
		backupOld: (count: number) => plural(count, { one: 'Bei einem Dienst ist das Backup zu alt', other: `Bei ${count} Diensten ist das Backup zu alt` }),
		restart: { title: (hosts: string) => `${hosts} braucht einen Neustart`, text: 'Der neue Kernel ist installiert, läuft aber noch nicht.' },
		agentOld: { title: (hosts: string) => `Update Agent veraltet: ${hosts}`, text: 'Den Befehl findest du unter „Einstellungen“ > „Update Agent“.' },
		agentProblem: { title: (hosts: string) => `Update Agent mit Problem: ${hosts}`, text: 'Den Grund findest du unter „Einstellungen“ > „Update Agent“.' },
		agentMissing: { title: (hosts: string) => `Update Agent fehlt: ${hosts}`, text: 'Ohne ihn weiß die App dort nicht, welche Updates warten.' },
		version: { title: (version: string) => `ProxmoxManager ${version} ist da`, text: 'Das Update startest du auf der Startseite.' },
		factor: { title: 'Die Zwei-Faktor-Anmeldung ist aus', text: 'Wer dein Passwort kennt, kommt hinein. Einschalten kannst du sie in deinem Konto.' },
		key: { title: 'Der API-Schlüssel darf mehr, als die App braucht', text: (privileges: string) => `Nicht nötig: ${privileges}` }
	},
	systems: {
		title: 'Wartende OS-Updates',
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
	apps: { title: 'Wartende App-Updates', none: 'Keine, soweit die App es weiß.', note: 'Ob sie Sicherheitslücken schließen, weiß die App nicht.' },
	backups: {
		title: 'Backups',
		good: (good: number, all: number) => `${good} von ${all} Diensten sind gesichert.`,
		exempt: (services: string) => `Ohne Backup gewollt: ${services}`
	},
	own: {
		title: 'ProxmoxManager selbst',
		version: 'Version',
		newest: (version: string) => `${version}, aktuell`,
		newer: (version: string, newer: string) => `${version}, neu ist ${newer}`,
		signIn: 'Anmeldung',
		factorOn: 'Passwort und Code vom Handy',
		factorOff: 'Nur Passwort',
		key: 'API-Schlüssel',
		keyFits: 'Hat nur die nötigen Rechte',
		keyMore: 'Hat mehr Rechte als nötig',
		agent: (host: string) => `Update Agent auf ${host}`,
		agentStates: { current: 'Aktuell', outdated: 'Veraltet', missing: 'Nicht eingerichtet', problem: 'Meldet ein Problem', offline: 'Host ist offline', checking: 'Wird geprüft', unknown: 'Unbekannt' }
	},
	list: {
		title: 'Die Lücken im Einzelnen',
		about: 'Die wartenden OS-Updates schließen sie. Jede steht nur einmal hier, auch wenn mehrere Systeme sie haben.',
		id: 'CVE-ID',
		score: 'Score',
		packages: 'Paket',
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
		offline: 'Ob es weitere Lücken gibt. Nicht alles ließ sich abfragen.',
		exploited: 'Ob Lücken schon ausgenutzt werden. Die Liste dazu ließ sich nicht abrufen.',
		backups: (services: string) => `Ob diese Dienste gesichert sind: ${services}`,
		logs: (hosts: string) => `Was in den Protokollen von ${hosts} steht. Die Angaben zu Backups können veraltet sein.`,
		always: ['Lücken, für die es noch kein Update gibt', 'Ob Backups sich wirklich zurückspielen lassen', 'Offene Ports, Firewall-Regeln, Passwörter und Einstellungen deiner Dienste']
	},
	madeWith: (version: string) => `Erstellt mit ProxmoxManager ${version}. Der Bericht ist eine Momentaufnahme und keine unabhängige Prüfung.`
};
