/** What the update helper reports, by its fixed codes */
export default {
	codes: {
		needs_input: { title: 'Bitte selbst machen', hint: 'Dieses Update stellt Fragen, die nur du beantworten kannst. Öffne die Konsole des Containers in Proxmox und gib dort „update“ ein.' },
		interrupted: { title: 'Das Update wurde unterbrochen', hint: 'Der Agent wurde mittendrin beendet. Prüfe, ob der Dienst läuft. Von selbst startet das Update nicht neu.' },
		own_container: { title: 'Hier läuft die App selbst', hint: 'Ihren eigenen Container aktualisiert die App nie.' },
		not_here: { title: 'Der Container ist nicht auf diesem Host', hint: 'Vielleicht ist er gerade umgezogen. Versuche es gleich noch einmal.' },
		not_community: { title: 'Dieser Container lässt sich nicht aktualisieren', hint: 'Er stammt nicht aus den Community Scripts.' },
		not_running: { title: 'Der Dienst läuft nicht', hint: 'Starte ihn zuerst, dann klappt das Update.' },
		locked: { title: 'Der Dienst ist gerade gesperrt', hint: 'Proxmox arbeitet noch daran, zum Beispiel an einem Backup. Versuche es danach noch einmal.' },
		unknown_system: { title: 'Das System im Container ist unbekannt', hint: 'Aktualisiere ihn in der Konsole von Proxmox.' },
		bind_mount: { title: 'Ein Snapshot geht hier nicht', hint: 'Der Container nutzt einen Ordner vom Host. Wähle stattdessen „Backup“.' },
		storage_missing: { title: 'Der Speicher für Backups ist nicht erreichbar', hint: 'Prüfe in Proxmox, ob er aktiv ist.' },
		pool_full: { title: 'Zu wenig Speicher für ein sicheres Update', hint: 'Der Thin-Pool liegt über dem Grenzwert. Schaffe erst Platz, sonst können alle Dienste darauf ausfallen.' },
		pool_unknown: { title: 'Der freie Speicher ist unbekannt', hint: 'Der Füllstand des Thin-Pools war nicht lesbar. Deshalb ist nichts passiert.' },
		no_updater: { title: 'Der Update-Befehl fehlt', hint: 'Im Container gibt es kein /usr/bin/update, oder er antwortet nicht.' },
		retired_source: { title: 'Der Update-Befehl ist veraltet', hint: 'Er zeigt auf eine abgeschaltete Adresse und täte nichts. Wie du ihn reparierst, steht in docs/update-agent.md.' },
		backup_failed: { title: 'Die Sicherung hat nicht geklappt', hint: 'Deshalb ist das Update nicht gestartet. Am Dienst hat sich nichts geändert.' },
		too_small: { title: 'Der Container ist zu klein für dieses Update', hint: 'Gib ihm in Proxmox mehr RAM oder Kerne und versuche es noch einmal.' },
		disk_full: { title: 'Im Container ist kaum noch Platz', hint: 'Vergrößere seine Platte in Proxmox oder räume auf.' },
		timeout: { title: 'Das Update hat zu lange gedauert', hint: 'Nach einer Stunde ist Schluss. Prüfe, ob der Dienst noch läuft.' },
		killed: { title: 'Das Update wurde abgebrochen', hint: 'Oft reicht dafür der RAM nicht. Prüfe, ob der Dienst noch läuft.' },
		update_failed: { title: 'Das Update ist fehlgeschlagen', hint: 'Die Ursache steht am Ende des Protokolls.' },
		not_answering: { title: 'Der Dienst antwortet nicht', hint: 'Das Update lief durch, aber unter der Adresse für den Funktionscheck kommt nichts Brauchbares.' },
		snapshot_missing: { title: 'Den Snapshot gibt es nicht mehr', hint: 'Er wurde inzwischen gelöscht. Zurückrollen geht damit nicht.' },
		rollback_failed: { title: 'Das Zurückrollen hat nicht geklappt', hint: 'Prüfe in Proxmox, ob der Dienst läuft und der Snapshot noch da ist.' },
		rolled_back: { title: 'Update hat nicht geklappt, alte Version läuft wieder', hint: 'Der Dienst hat danach nicht mehr geantwortet. Die App ist deshalb automatisch auf den Snapshot zurückgegangen.' },
		rolled_back_down: { title: 'Läuft auch nach dem Zurückrollen nicht', hint: 'Nach dem Update hat er nicht mehr geantwortet, und mit der alten Version auch nicht. Sieh bitte selbst nach.' },
		auto_rollback_failed: { title: 'Läuft nicht, und das Zurückrollen hat nicht geklappt', hint: 'Nach dem Update antwortet der Dienst nicht mehr. Prüfe in Proxmox, ob der Container läuft und der Snapshot noch da ist.' },
		log_stopped: { title: 'Der Dienst läuft nicht', hint: 'Sein Log ist erst wieder lesbar, wenn er läuft.' },
		log_failed: { title: 'Das Log ist nicht lesbar', hint: 'Der Container antwortet nicht, oder er führt kein Log.' },
		cleanup_failed: { title: 'Der alte Snapshot ließ sich nicht löschen', hint: 'Die App versucht es später noch einmal. Du kannst ihn auch in Proxmox löschen.' },
		os_unsupported: { title: 'Das geht hier nicht', hint: 'OS-Updates kann die App bisher nur mit Debian und Ubuntu.' },
		restart_failed: { title: 'Der Neustart hat nicht geklappt', hint: 'Die Pakete sind aktualisiert. Prüfe, ob der Container läuft, und starte ihn sonst von Hand.' },
		sources_failed: { title: 'Nicht alle Paketquellen haben geantwortet', hint: 'Was ging, ist aktualisiert. Welche Quelle fehlt, steht im Protokoll.' },
		outdated: { title: 'Der Update Agent ist zu alt', hint: 'Aktualisiere ihn auf diesem Host. Den Befehl dafür findest du unter „Einstellungen“ > „Update Agent“.' },
		busy: { title: 'Auf diesem Host läuft schon ein Update', hint: 'Warte, bis es fertig ist. Vielleicht löscht die App auch nur kurz einen alten Snapshot.' },
		unknown_job: { title: 'Diesen Lauf kennt der Agent nicht mehr', hint: 'Alte Protokolle räumt er irgendwann weg.' },
		invalid: { title: 'Der Agent versteht den Auftrag nicht', hint: 'Vermutlich haben App und Agent verschiedene Stände. Bringe beide auf denselben.' }
	},
	/** Why the helper could not be asked */
	kinds: {
		missing: { title: 'Der Update Agent fehlt', hint: 'Ohne ihn kann die App keine Container aktualisieren und keine Logs zeigen. Die Befehle zum Einrichten findest du unter „Einstellungen“ > „Update Agent“.' },
		unreachable: { title: 'Der Update Agent antwortet nicht', hint: 'Prüfe auf dem Host: systemctl status proxmoxmanager-helper' },
		certificate: { title: 'Das Zertifikat des Agents ist nicht vertrauenswürdig', hint: 'Prüfe HELPER_CA_FILE und die Adresse in HELPERS.' },
		auth: { title: 'Der Update Agent lehnt die App ab', hint: 'Token oder Adresse der App stimmen nicht mit seinen Einstellungen überein. Die Befehle zur Reparatur findest du unter „Einstellungen“ > „Update Agent“.' }
	},
	other: { title: 'Im Agent ist etwas schiefgegangen', hint: 'Die Originalmeldung hilft bei der Suche nach der Ursache.' },
	rollbackInterrupted: { title: 'Das Zurückrollen wurde unterbrochen', hint: 'Der Agent wurde mittendrin beendet. Prüfe in Proxmox, ob der Dienst läuft.' },
	rollbackNotAnswering: { title: 'Der Dienst antwortet nicht', hint: 'Zurückgerollt ist er, aber unter der Adresse für den Funktionscheck kommt nichts Brauchbares.' },
	cleanupInterrupted: { title: 'Das Aufräumen wurde unterbrochen', hint: 'Die App versucht es später noch einmal.' },
	maybeSent: 'Der Auftrag kam vielleicht trotzdem an. Schau gleich noch einmal nach.',
	/** Why an update was not undone, although the schedule asks for it */
	noRollback: {
		down_before: 'Automatisch zurückgerollt wurde nicht, weil der Dienst schon vor dem Update nicht geantwortet hat.',
		other_address: 'Automatisch zurückgerollt wurde nicht, weil die Adresse für den Funktionscheck nicht direkt zu diesem Container gehört.',
		still_running: 'Der Dienst läuft trotzdem, deshalb wurde nicht zurückgerollt.',
		unclear: 'Automatisch zurückgerollt wurde nicht, weil unklar war, ob es am Update liegt.'
	},
	both: (hint: string, reason: string) => `${hint} ${reason}`,
	/**
	 * The agent's own lines in a log. In German they have to be exactly as in
	 * helper/*.go, because they are recognised by them. The values come in the same order.
	 */
	log: {
		check: '== Prüfen',
		snapshot: (name: string) => `== Snapshot ${name}`,
		backup: (storage: string) => `== Backup nach ${storage}`,
		noBackup: '== Ohne Sicherung',
		update: (name: string) => `== Update von ${name}`,
		osUpdate: (name: string) => `== OS-Update von ${name}`,
		pool: (name: string, data: string, metadata: string) => `== Thin-Pool ${name}: Daten ${data} %, Metadaten ${metadata} %`,
		restart: '== Neustart, damit alle Programme die neuen Pakete nutzen',
		verify: (address: string) => `== Funktionscheck: ${address}`,
		noVerify: '== Kein Funktionscheck, weil keine Adresse eingetragen ist',
		answers: (status: string) => `== Der Dienst antwortet mit ${status}`,
		answersSelfSigned: '== Der Dienst antwortet, sein Zertifikat ist selbst signiert',
		otherAddress: '== Kein automatisches Zurückrollen: Die Adresse für den Funktionscheck gehört nicht zu diesem Container',
		downBefore: '== Kein automatisches Zurückrollen: Der Dienst antwortet schon vor dem Update nicht',
		stillRunning: '== Nicht zurückgerollt: Der Dienst läuft trotzdem',
		unclear: '== Nicht zurückgerollt: Es ist unklar, ob es am Update liegt',
		undo: (snapshot: string) => `== Der Dienst läuft nicht. Automatisch zurück auf ${snapshot}`,
		rollback: (snapshot: string) => `== Zurückrollen auf ${snapshot}`,
		deleteSnapshot: (name: string) => `== Snapshot löschen: ${name}`,
		snapshotGone: (name: string) => `== Den Snapshot gibt es nicht mehr: ${name}`,
		tooLong: 'Das Protokoll ist zu lang. Der Rest fehlt.'
	},
	/** The same for the original message of a failed job */
	details: {
		noTag: 'Tag community-script fehlt',
		notRunning: 'Der Container läuft nicht',
		pool: (name: string, data: string, metadata: string, limit: string) => `${name}: Daten ${data} %, Metadaten ${metadata} %, Grenze ${limit} %`,
		sources: 'apt-get update: nicht alle Paketquellen haben geantwortet',
		answers: (address: string, status: string) => `${address} antwortet mit ${status}`
	}
};
