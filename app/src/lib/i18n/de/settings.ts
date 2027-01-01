export default {
	title: 'Einstellungen',
	device: 'Anzeige auf diesem Gerät',
	language: 'Sprache',
	languageAuto: 'Automatisch',
	languageHint: 'Automatisch verwendet die Sprache des Browsers',
	colors: 'Farben',
	themes: { auto: 'Automatisch', light: 'Hell', dark: 'Dunkel, Orange', green: 'Dunkel, Grün', blue: 'Dunkel, Blau', violet: 'Dunkel, Violett' },
	tech: { label: 'Technik-Ansicht', hint: 'Zeigt mehr Werte, zum Beispiel CPU und RAM auf den Karten' },
	expert: { label: 'Profi-Ansicht', hint: 'Zeigt bei Updates, welche Sicherheitslücken sie schließen. Dafür gehen Paketnamen und Versionen an OSV.dev, und die Namen der Apps an GitHub.' },
	/** Follows the hint above while that message is on */
	expertPush: 'Schaltest du sie aus, kommt auch kein Push zu ausgenutzten Sicherheitslücken mehr.',
	setup: 'Einrichtung',
	notifications: { title: 'Benachrichtigungen', off: 'Aus', on: 'An', unfinished: 'Noch nicht fertig eingerichtet' },
	helpers: {
		title: 'Update Agent',
		commands: 'Befehle zum Einrichten und Aktualisieren',
		outdated: (count: number) => `${count} Update nötig`,
		missing: (count: number) => `${count} nicht eingerichtet`,
		problem: (count: number) => `${count} mit Problem`,
		offline: (count: number) => `${count} offline`,
		current: 'Auf allen Hosts aktuell'
	},
	report: 'Sicherheit',
	limits: 'Grenzwerte',
	percentUnit: '%',
	daysUnit: 'Tagen',
	poolLimit: { label: 'Speicher ist knapp ab', hint: 'Dann warnt die App und startet keine Updates', wrong: 'Der Grenzwert muss zwischen 50 und 95 Prozent liegen.' },
	backupDays: { label: 'Backup ist zu alt nach', hint: 'Dann wird die Ampel gelb' },
	snapshotDays: { label: 'Update-Snapshots löschen nach', hint: 'Deine eigenen Snapshots bleiben immer erhalten' },
	wrongDays: 'Wähle zwischen 1 und 90 Tagen.',
	saved: 'Gespeichert.',
	notSaved: (reason: string) => `Nicht gespeichert. ${reason}`,
	access: 'Zugang',
	certificate: {
		title: 'Warnung im Browser beheben',
		text: 'Optional, einmal pro Gerät. Danach gilt die Verbindung als sicher.',
		devices: {
			Mac: 'Datei doppelklicken, in der Schlüsselbundverwaltung „Undryx Server CA“ öffnen (bei älteren Installationen „ProxmoxManager CA“) und unter „Vertrauen“ auf „Immer vertrauen“ stellen.',
			Windows: 'Datei doppelklicken und „Zertifikat installieren“ wählen. Als Speicher „Vertrauenswürdige Stammzertifizierungsstellen“ angeben, nicht die automatische Auswahl.',
			iPhone: 'In Safari laden und das Profil in den Einstellungen installieren. Danach unter Allgemein, Info, Zertifikatsvertrauenseinstellungen einschalten.',
			Android: 'Laden, dann in den Einstellungen nach „CA-Zertifikat“ suchen, „Trotzdem installieren“ wählen und die Datei öffnen.'
		},
		load: 'Zertifikat laden'
	}
};
