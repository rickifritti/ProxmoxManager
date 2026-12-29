import { pluralOf } from '../plural.ts';

const plural = pluralOf('de');

/** What the server reports: the state of the cluster, and why something did not work */
export default {
	headline: {
		problems: (count: number) => plural(count, { one: 'Ein Problem gefunden', other: `${count} Probleme gefunden` }),
		services: (count: number) => plural(count, { one: 'Ein Dienst mit Problemen', other: `${count} Dienste mit Problemen` }),
		nothing: 'Keine Dienste sichtbar',
		good: 'Alles läuft'
	},
	quorum: { title: 'Der Cluster hat keine Mehrheit', text: 'Zu viele Hosts fehlen. Bis sie zurück sind, lässt sich nichts starten oder ändern.' },
	hostOffline: {
		title: (host: string) => `Host ${host} ist offline`,
		text: (count: number) =>
			count === 0
				? 'Darauf liegt kein Dienst.'
				: plural(count, { one: 'Ein Dienst darauf ist vermutlich nicht erreichbar.', other: `${count} Dienste darauf sind vermutlich nicht erreichbar.` })
	},
	unknown: { title: (service: string) => `${service}: Zustand unbekannt`, text: (host: string) => `Host ${host} ist erreichbar, meldet aber keinen Zustand für diesen Dienst.` },
	down: { title: (service: string) => `${service} läuft nicht`, text: 'Der Dienst soll automatisch starten, ist aber aus.' },
	disk: { title: (service: string) => `${service}: Platte fast voll`, text: (share: string) => `${share} sind belegt. Ist sie voll, kann der Dienst ausfallen.` },
	pool: {
		title: (host: string) => `Speicher auf ${host} wird knapp`,
		data: (share: string) => `Der Speicher ist zu ${share} belegt. Ist der Pool voll, können alle Dienste darauf ausfallen.`,
		meta: (share: string) => `Die Metadaten sind zu ${share} belegt. Ist der Pool voll, können alle Dienste darauf ausfallen.`
	},
	poolError: { title: (host: string) => `Speicher auf ${host} nicht lesbar`, text: 'Der Füllstand des Thin-Pools ist gerade unbekannt.' },
	backupJob: { title: (host: string) => `Der Backup-Auftrag auf ${host} ist gescheitert`, text: 'Er ist abgebrochen, bevor ein Dienst gesichert wurde.' },
	backupFailed: {
		one: (service: string) => `${service}: Backup fehlgeschlagen`,
		many: (count: number) => `${count} Backups sind fehlgeschlagen`,
		noneBefore: 'Ein älteres Backup hat die App nicht gefunden.',
		goodBefore: 'Ein älteres Backup war erfolgreich.'
	},
	backupMissing: {
		none: (service: string) => `${service}: noch kein Backup`,
		gone: (service: string) => `${service}: Backup-Datei fehlt`,
		old: (service: string) => `${service}: Backup zu alt`,
		many: (count: number) => `${count} Dienste ohne aktuelles Backup`,
		notInLogs: 'In den Protokollen von Proxmox ist keines verzeichnet.',
		notOnStorage: 'Das letzte Backup war erfolgreich, aber die Datei ist auf keinem Speicher mehr zu finden.',
		age: (days: number) => plural(days, { one: 'Das letzte ist 1 Tag alt.', other: `Das letzte ist ${days} Tage alt.` })
	},
	schedulesMissed: 'Geplante Updates sind nicht gestartet',
	/** Why Proxmox did not answer */
	proxmox: {
		unreachable: { title: 'Proxmox ist nicht erreichbar', hint: 'Prüfe, ob die Hosts eingeschaltet sind und im Netz antworten.' },
		certificate: { title: 'Das Zertifikat von Proxmox ist nicht vertrauenswürdig', hint: 'Hinterlege die CA deines Clusters. Die Anleitung steht in docs/installation.md.' },
		auth: { title: 'Proxmox lehnt den API-Token ab', hint: 'Der Token ist falsch, abgelaufen oder gelöscht. Lege ihn neu an.' },
		forbidden: { title: 'Dem API-Token fehlen Rechte', hint: 'Nötig sind VM.Audit, Sys.Audit und Datastore.Audit, zum Steuern auch VM.PowerMgmt.' },
		timeout: { title: 'Proxmox antwortet zu langsam', hint: 'Die Hosts sind vielleicht stark ausgelastet. Versuche es gleich noch einmal.' },
		node: { title: 'Der Host antwortet nicht', hint: 'Der Cluster ist erreichbar, dieser Host aber nicht.' },
		other: { title: 'Proxmox meldet einen Fehler', hint: 'Die Originalmeldung hilft bei der Suche nach der Ursache.' }
	},
	internal: 'Interner Fehler, siehe Log der App.',
	/** Why an action on a service failed */
	power: {
		locked: { title: 'Der Dienst ist gerade gesperrt', hint: (reason: string) => `${reason} Versuche es danach noch einmal.` },
		noShutdown: { title: 'Der Dienst reagiert nicht auf das Herunterfahren', hint: 'Er läuft weiter. Warte noch etwas, oder stoppe ihn hart.' },
		changed: { title: 'Der Zustand hat sich schon geändert', hint: 'Inzwischen wurde eine andere Aktion ausgeführt. Es wurde nichts geändert.' },
		quorum: { title: 'Der Cluster hat keine Mehrheit', hint: 'Zu viele Hosts fehlen. Bis sie zurück sind, ist das nicht möglich.' },
		memory: { title: 'Auf dem Host ist zu wenig RAM frei', hint: 'Stoppe einen anderen Dienst und versuche es noch einmal.' },
		forbidden: { title: 'Dem API-Token fehlt das Recht zum Steuern', hint: 'Gib der Rolle zusätzlich VM.PowerMgmt.' },
		maybeSent: 'Der Auftrag ist möglicherweise trotzdem angekommen. Prüfe den Zustand.',
		noStop: { title: 'Das Stoppen ist fehlgeschlagen', hint: 'Die Originalmeldung hilft bei der Suche nach der Ursache.' },
		noStart: { title: 'Der Dienst konnte nicht starten', hint: 'Die Ursache steht meist im Protokoll unter „Aufgaben“.' }
	},
	locks: {
		backup: 'Gerade läuft ein Backup.',
		snapshot: 'Gerade wird ein Snapshot angelegt.',
		'snapshot-delete': 'Gerade wird ein Snapshot gelöscht.',
		rollback: 'Gerade wird zurückgerollt.',
		migrate: 'Der Dienst zieht gerade auf einen anderen Host um.',
		create: 'Der Dienst wird gerade angelegt.',
		clone: 'Der Dienst wird gerade kopiert.',
		disk: 'An der Platte wird gerade gearbeitet.'
	},
	otherLock: (lock: string) => `Proxmox hat den Dienst gesperrt (${lock}).`
};
