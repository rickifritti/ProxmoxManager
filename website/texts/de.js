/* What app.js says. Everything else stands in index.html. */
window.TEXTS = {
	/* Screens of the preview, for those who cannot see them */
	names: {
		start: 'Übersicht mit vier Problemen', gestartet: 'Übersicht, Paperless startet', suche: 'Suche mit dem Treffer „Jellyfin neu starten“',
		'dienst-103': 'Seite von Vaultwarden', 'dienst-104': 'Seite von Jellyfin', 'dienst-201': 'Seite von Paperless', 'dienst-202': 'Seite von Immich',
		backups: 'Backups aller Dienste', aufgaben: 'Aufgaben', speicher: 'Speicher mit Prognose', netzwerk: 'Netzwerk mit allen IPs',
		einstellungen: 'Einstellungen', konto: 'Konto mit Zwei-Faktor-Anmeldung und Geräten', helfer: 'Update Agent', push: 'Beispiele für Nachrichten auf dem Handy', 'push-an': 'Benachrichtigungen einrichten', zeitplaene: 'Zeitplan mit Verlauf',
		os: 'OS-Updates', luecken: 'OS-Updates mit den Sicherheitslücken von Grafana', updates: 'Updates für fünf Apps',
		'gewaehlt-1': 'Mealie ist angehakt', gewaehlt: 'Mealie und Immich sind angehakt', lauf: 'Das Update läuft', fertig: 'Zwei Apps sind aktualisiert'
	},
	/* Guided ways through the preview: title, then one sentence per screen */
	tasks: {
		update: ['Apps aktualisieren', 'Öffne „Updates“.', 'Hake Mealie an.', 'Jetzt noch Immich. Du siehst, wie vorher gesichert wird.', 'Klick auf „Jetzt aktualisieren“.', 'Das Update läuft: prüfen, sichern, aktualisieren, Funktionscheck.', 'Fertig, beide Apps sind aktuell. Schau dich gern weiter um.'],
		start: ['Dienst starten', 'Paperless ist ausgefallen. Klick auf „Starten“.', 'Paperless startet, ein Problem weniger.'],
		holes: ['Sicherheitslücken ansehen', 'Öffne den Reiter „OS“.', 'Klapp bei Grafana die Lücken auf.', 'Jede Lücke mit Score. Eine davon wird schon ausgenutzt.'],
		schedule: ['Zeitplan mit Verlauf', 'Öffne „Zeitpläne“.', 'Jeder Punkt ist ein Lauf: Grün hat geklappt, das rote Kreuz ist fehlgeschlagen.'],
		push: ['Push aufs Handy', 'Öffne oben rechts die Einstellungen.', 'Öffne „Benachrichtigungen“.', 'So sehen die Nachrichten aus. Klick auf „Einschalten“.', 'Drei Schritte, dann kommen sie an.']
	},
	free: 'Du bist frei unterwegs.',
	/* The button shows what you get */
	theme: { hell: ['Hell', 'App hell zeigen'], dunkel: ['Dunkel', 'App dunkel zeigen'] },
	/* What happens during an update */
	run: {
		checking: 'Wird geprüft …', checked: 'Neue Version gefunden', saving: 'Snapshot wird angelegt …', saved: 'Snapshot liegt bereit',
		updating: 'Wird aktualisiert …', updated: 'Neue Version installiert', asking: 'Antwortet der Dienst?', answers: 'Dienst antwortet', silent: 'Keine Antwort',
		restoring: 'Snapshot wird zurückgeholt …', restored: 'Snapshot zurückgeholt', undoing: 'Wird rückgängig gemacht …', undone: 'Rückgängig gemacht',
		way: 'Falls etwas schiefgeht', wayBack: 'Zurück auf den Snapshot'
	},
	/* State of the service meanwhile */
	service: { old: '2.20.1 läuft', updating: 'wird aktualisiert', starting: 'startet', fresh: '2.20.3 läuft', silent: 'antwortet nicht', restoring: 'wird zurückgeholt', back: '2.20.1 läuft wieder' },
	ends: {
		good: ['Der Dienst antwortet, das Update ist fertig. Den Snapshot behält ProxmoxManager noch 7 Tage.', 'Fällt dir später etwas auf, rollst du mit einem Klick zurück.'],
		bad: ['Der Dienst antwortet nicht. ProxmoxManager holt den Snapshot zurück, und du bekommst Bescheid.', 'Von selbst geht das bei geplanten App-Updates mit Snapshot, wenn du es im Zeitplan einschaltest. Nach einem Update von Hand reicht ein Klick.']
	},
	/* How it works together: button, text, state of the service that it is about */
	cases: {
		look: ['Nachsehen', 'Du öffnest die Adresse im Browser. ProxmoxManager fragt nur einen Host, hier pve-1, und der antwortet für den ganzen Cluster. Ist er nicht erreichbar, springt pve-2 ein.', ''],
		start: ['Starten', 'Du startest Grafana auf dem Handy. ProxmoxManager gibt das an die Proxmox-API weiter, und die startet den Container.', 'startet'],
		update: ['Aktualisieren', 'Das macht der Update Agent auf dem Host, auf dem der Container liegt. Er sichert Immich zuerst, dann läuft das Update im Container.', 'Update'],
		push: ['Nachricht', 'Jellyfin fällt aus. ProxmoxManager erfährt das von der Proxmox-API und meldet es über ntfy auf dein Handy, auch unterwegs. Am Router musst du nichts öffnen.', 'aus'],
		versions: ['Neue Versionen', 'Danach schaut ProxmoxManager bei GitHub und einigen Paketquellen. Schaltest du die Profi-Ansicht ein, fragt er OSV.dev nach Sicherheitslücken.', '']
	},
	running: 'läuft',
	spare: 'Reserve',
	features: {
		zeitplaene: ['Zeitpläne mit Verlauf', 'Täglich, wöchentlich oder monatlich. Die Zeitachse zeigt jeden Lauf und den nächsten Termin.'],
		backups: ['Backup-Ampel', 'Was fehlgeschlagen oder zu alt ist, steht oben.'],
		suche: ['Suche, die auch handelt', '„jelly neu“ eintippen, Enter, Jellyfin startet neu.'],
		luecken: ['Sicherheitslücken im Blick', 'Die Profi-Ansicht zeigt, welche Lücken ein OS-Update schließt und welche schon ausgenutzt werden.'],
		speicher: ['Speicher mit Prognose', 'Du siehst, wann ein Speicher voll sein wird.'],
		netzwerk: ['Alle IPs auf einer Seite', 'Doppelt vergebene fallen sofort auf.'],
		push: ['Nachricht aufs Handy', 'Wenn ein Dienst ausfällt oder ein Backup fehlschlägt.']
	},
	copy: { now: 'Kopieren', done: 'Kopiert', marked: 'Markiert' }
};
