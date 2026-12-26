/** What the update helper reports, by its fixed codes */
export default {
	codes: {
		needs_input: { title: 'Bitte selbst machen', hint: 'Dieses Update stellt Fragen, die nur du beantworten kannst. Öffne die Konsole des Containers in Proxmox und gib dort „update“ ein.' },
		interrupted: { title: 'Das Update wurde unterbrochen', hint: 'Der Helfer wurde mittendrin beendet. Prüfe, ob der Dienst läuft. Von selbst startet das Update nicht neu.' },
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
		retired_source: { title: 'Der Update-Befehl ist veraltet', hint: 'Er zeigt auf eine abgeschaltete Adresse und täte nichts. Wie du ihn reparierst, steht in docs/update-helfer.md.' },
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
		outdated: { title: 'Der Update-Helfer ist zu alt', hint: 'Aktualisiere ihn auf diesem Host. Den Befehl dafür findest du unter „Einstellungen“ > „Update-Helfer“.' },
		busy: { title: 'Auf diesem Host läuft schon ein Update', hint: 'Warte, bis es fertig ist. Vielleicht löscht die App auch nur kurz einen alten Snapshot.' },
		unknown_job: { title: 'Diesen Lauf kennt der Helfer nicht mehr', hint: 'Alte Protokolle räumt er irgendwann weg.' },
		invalid: { title: 'Der Helfer versteht den Auftrag nicht', hint: 'Vermutlich haben App und Helfer verschiedene Stände. Bringe beide auf denselben.' }
	},
	/** Why the helper could not be asked */
	kinds: {
		missing: { title: 'Der Update-Helfer fehlt', hint: 'Ohne ihn kann die App keine Container aktualisieren und keine Logs zeigen. Die Befehle zum Einrichten findest du unter „Einstellungen“ > „Update-Helfer“.' },
		unreachable: { title: 'Der Update-Helfer antwortet nicht', hint: 'Prüfe auf dem Host: systemctl status proxmoxmanager-helper' },
		certificate: { title: 'Das Zertifikat des Helfers ist nicht vertrauenswürdig', hint: 'Prüfe HELPER_CA_FILE und die Adresse in HELPERS.' },
		auth: { title: 'Der Update-Helfer lehnt die App ab', hint: 'Token oder Adresse der App stimmen nicht mit seinen Einstellungen überein. Die Befehle zur Reparatur findest du unter „Einstellungen“ > „Update-Helfer“.' }
	},
	other: { title: 'Im Helfer ist etwas schiefgegangen', hint: 'Die Originalmeldung hilft bei der Suche nach der Ursache.' },
	rollbackInterrupted: { title: 'Das Zurückrollen wurde unterbrochen', hint: 'Der Helfer wurde mittendrin beendet. Prüfe in Proxmox, ob der Dienst läuft.' },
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
	both: (hint: string, reason: string) => `${hint} ${reason}`
};
