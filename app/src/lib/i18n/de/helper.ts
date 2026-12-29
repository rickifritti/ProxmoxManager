/** What the update helper reports, by its fixed codes */
export default {
	codes: {
		needs_input: { title: 'Manuelles Update nötig', hint: 'Dieses Update stellt Fragen, die nur du beantworten kannst. Öffne die Konsole des Containers in Proxmox und gib dort „update“ ein.' },
		interrupted: { title: 'Das Update wurde unterbrochen', hint: 'Der Agent wurde währenddessen beendet. Prüfe, ob der Dienst läuft. Das Update startet nicht automatisch neu. Läuft es im Container noch weiter, lässt sich so lange kein neues starten.' },
		own_container: { title: 'Hier läuft die App selbst', hint: 'Ihren eigenen Container aktualisiert die App nie.' },
		not_here: { title: 'Der Container ist nicht auf diesem Host', hint: 'Vielleicht ist er gerade umgezogen. Versuche es gleich noch einmal.' },
		not_community: { title: 'Dieser Container lässt sich nicht aktualisieren', hint: 'Er stammt nicht aus den Community Scripts.' },
		not_running: { title: 'Der Dienst läuft nicht', hint: 'Starte ihn vor dem Update.' },
		locked: { title: 'Der Dienst ist gerade gesperrt', hint: 'Proxmox arbeitet noch daran, zum Beispiel an einem Backup. Versuche es danach noch einmal.' },
		still_updating: { title: 'Im Container läuft noch ein Update', hint: 'Es wurde in der Konsole gestartet oder ist von einem unterbrochenen Lauf übrig. Warte, bis es fertig ist. Spätestens nach einer Stunde bricht ein übriges Update ab.' },
		unknown_system: { title: 'Das System im Container ist unbekannt', hint: 'Aktualisiere ihn in der Konsole von Proxmox.' },
		bind_mount: { title: 'Ein Snapshot ist hier nicht möglich', hint: 'Der Container nutzt einen Ordner vom Host. Wähle stattdessen „Backup“.' },
		storage_missing: { title: 'Der Speicher für Backups ist nicht erreichbar', hint: 'Prüfe in Proxmox, ob er aktiv ist.' },
		pool_full: { title: 'Zu wenig Speicher für ein sicheres Update', hint: 'Der Thin-Pool liegt über dem Grenzwert. Gib zuerst Speicherplatz frei, sonst können alle Dienste darauf ausfallen.' },
		pool_unknown: { title: 'Der freie Speicher ist unbekannt', hint: 'Der Füllstand des Thin-Pools war nicht lesbar. Deshalb wurde nichts geändert.' },
		no_updater: { title: 'Der Update-Befehl fehlt', hint: 'Im Container gibt es kein /usr/bin/update, oder er antwortet nicht.' },
		retired_source: { title: 'Der Update-Befehl ist veraltet', hint: 'Er verweist auf eine abgeschaltete Adresse und hätte keine Wirkung. Wie du ihn reparierst, steht in docs/update-agent.md.' },
		backup_failed: { title: 'Die Sicherung ist fehlgeschlagen', hint: 'Deshalb ist das Update nicht gestartet. Am Dienst hat sich nichts geändert.' },
		too_small: { title: 'Der Container ist zu klein für dieses Update', hint: 'Gib ihm in Proxmox mehr RAM oder Kerne und versuche es noch einmal.' },
		disk_full: { title: 'Im Container ist kaum noch Speicherplatz frei', hint: 'Vergrößere seine Platte in Proxmox oder lösche nicht benötigte Dateien.' },
		timeout: { title: 'Das Update hat zu lange gedauert', hint: 'Nach einer Stunde wird es abgebrochen. Prüfe, ob der Dienst noch läuft.' },
		killed: { title: 'Das Update wurde abgebrochen', hint: 'Häufige Ursache ist zu wenig RAM. Prüfe, ob der Dienst noch läuft.' },
		update_failed: { title: 'Das Update ist fehlgeschlagen', hint: 'Die Ursache steht am Ende des Protokolls.' },
		not_answering: { title: 'Der Dienst antwortet nicht', hint: 'Das Update wurde ausgeführt, aber die Adresse für den Funktionscheck liefert keine gültige Antwort.' },
		service_crashed: { title: 'Ein Dienst im Container ist abgestürzt', hint: 'Das Update wurde ausgeführt, aber seitdem läuft mindestens ein Dienst im Container nicht mehr richtig. Welcher es ist, steht im Protokoll.' },
		snapshot_missing: { title: 'Den Snapshot gibt es nicht mehr', hint: 'Er wurde inzwischen gelöscht. Zurückrollen ist damit nicht möglich.' },
		rollback_failed: { title: 'Das Zurückrollen ist fehlgeschlagen', hint: 'Prüfe in Proxmox, ob der Dienst läuft und der Snapshot noch vorhanden ist.' },
		rolled_back: { title: 'Update fehlgeschlagen, alte Version läuft wieder', hint: 'Der Dienst hat danach nicht mehr geantwortet. Die App hat deshalb automatisch den Snapshot wiederhergestellt.' },
		rolled_back_down: { title: 'Läuft auch nach dem Zurückrollen nicht', hint: 'Der Dienst antwortet weder mit der neuen noch mit der alten Version. Prüfe ihn in Proxmox.' },
		auto_rollback_failed: { title: 'Läuft nicht, Zurückrollen fehlgeschlagen', hint: 'Nach dem Update antwortet der Dienst nicht mehr. Prüfe in Proxmox, ob der Container läuft und der Snapshot noch vorhanden ist.' },
		log_stopped: { title: 'Der Dienst läuft nicht', hint: 'Sein Log ist erst wieder lesbar, wenn er läuft.' },
		log_failed: { title: 'Das Log ist nicht lesbar', hint: 'Der Container antwortet nicht, oder er führt kein Log.' },
		cleanup_failed: { title: 'Der alte Snapshot ließ sich nicht löschen', hint: 'Die App versucht es später noch einmal. Du kannst ihn auch in Proxmox löschen.' },
		os_unsupported: { title: 'Hier nicht möglich', hint: 'OS-Updates unterstützt die App bisher nur für Debian und Ubuntu.' },
		restart_failed: { title: 'Der Neustart ist fehlgeschlagen', hint: 'Die Pakete sind aktualisiert. Prüfe, ob der Container läuft, und starte ihn sonst manuell.' },
		sources_failed: { title: 'Nicht alle Paketquellen haben geantwortet', hint: 'Pakete aus den übrigen Quellen sind aktualisiert. Welche Quelle fehlt, steht im Protokoll.' },
		outdated: { title: 'Der Update Agent ist zu alt', hint: 'Aktualisiere ihn auf diesem Host. Den Befehl dafür findest du unter „Einstellungen“ > „Update Agent“.' },
		busy: { title: 'Auf diesem Host läuft bereits ein Update', hint: 'Warte, bis es fertig ist. Möglicherweise löscht die App gerade einen alten Snapshot.' },
		unknown_job: { title: 'Diesen Lauf kennt der Agent nicht mehr', hint: 'Alte Protokolle löscht er nach einiger Zeit.' },
		invalid: { title: 'Der Agent versteht den Auftrag nicht', hint: 'Vermutlich haben App und Agent unterschiedliche Versionen. Aktualisiere beide.' }
	},
	/** Why the helper could not be asked */
	kinds: {
		missing: { title: 'Der Update Agent fehlt', hint: 'Ohne ihn kann die App keine Container aktualisieren und keine Logs zeigen. Die Befehle zum Einrichten findest du unter „Einstellungen“ > „Update Agent“.' },
		unreachable: { title: 'Der Update Agent antwortet nicht', hint: 'Prüfe auf dem Host: systemctl status proxmoxmanager-helper' },
		certificate: { title: 'Das Zertifikat des Agents ist nicht vertrauenswürdig', hint: 'Prüfe HELPER_CA_FILE und die Adresse in HELPERS.' },
		auth: { title: 'Der Update Agent lehnt die App ab', hint: 'Token oder Adresse der App stimmen nicht mit seinen Einstellungen überein. Die Befehle zur Reparatur findest du unter „Einstellungen“ > „Update Agent“.' }
	},
	/** What apt says about a source in the log. The command comes last, so that it is easy to copy. */
	sourceConsent: {
		title: 'Eine Paketquelle braucht deine Zustimmung',
		hint: (names: string[], missing: string[], command: string) =>
			`${names.length > 0 ? `Geändert hat sich: ${names.join(', ')}. ` : 'Eine Quelle hat ihre Angaben geändert. '}apt nutzt die Quelle erst wieder, wenn du zustimmst. Die übrigen Pakete sind aktualisiert.${missing.length > 0 ? ` Außerdem nicht abrufbar: ${missing.join(', ')}.` : ''} Wenn du der Änderung vertraust, gib in der Konsole des Containers ein: ${command}`
	},
	sourceMissing: {
		title: 'Eine Paketquelle war nicht abrufbar',
		hint: (names: string[]) => `Betroffen: ${names.join(', ')}. Pakete aus den übrigen Quellen sind aktualisiert. Den Grund findest du im Protokoll.`
	},
	other: { title: 'Im Agent ist ein Fehler aufgetreten', hint: 'Die Originalmeldung hilft bei der Suche nach der Ursache.' },
	rollbackInterrupted: { title: 'Das Zurückrollen wurde unterbrochen', hint: 'Der Agent wurde währenddessen beendet. Prüfe in Proxmox, ob der Dienst läuft.' },
	rollbackNotAnswering: { title: 'Der Dienst antwortet nicht', hint: 'Er wurde zurückgerollt, aber die Adresse für den Funktionscheck liefert keine gültige Antwort.' },
	cleanupInterrupted: { title: 'Das Aufräumen wurde unterbrochen', hint: 'Die App versucht es später noch einmal.' },
	maybeSent: 'Der Auftrag ist möglicherweise trotzdem angekommen. Prüfe es in einem Moment noch einmal.',
	/** Why an update was not undone, although the schedule asks for it */
	noRollback: {
		down_before: 'Automatisch zurückgerollt wurde nicht, weil der Dienst schon vor dem Update nicht geantwortet hat.',
		other_address: 'Automatisch zurückgerollt wurde nicht, weil die Adresse für den Funktionscheck nicht direkt zu diesem Container gehört.',
		still_running: 'Der Dienst läuft trotzdem, deshalb wurde nicht zurückgerollt.',
		still_answering: 'Automatisch zurückgerollt wurde nicht, weil die Adresse des Dienstes noch antwortet.',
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
		noCrash: '== Kein Dienst im Container ist durch das Update abgestürzt',
		crashed: (names: string) => `== Seit dem Update abgestürzt: ${names}`,
		crashUnknown: '== Ob Dienste im Container abgestürzt sind, ließ sich nicht prüfen',
		stillAnswering: '== Nicht zurückgerollt: Die Adresse des Dienstes antwortet noch',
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
