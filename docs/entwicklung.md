# Entwicklung

Für alle, die am Code arbeiten. Zum Benutzen der App reicht die [README](../README.md).

## Demo auf dem MacBook

Braucht Node.js 24, aber keinen Proxmox.

```sh
cd app
npm install
npm run demo
```

Dann <http://localhost:3000> öffnen. Name `demo`, Passwort `demo`. Oben lässt sich zwischen fünf Beispielfällen wechseln.

`npm run demo:lan` macht die Demo im Heimnetz sichtbar, zum Beispiel für das iPhone. Nur zum Ansehen benutzen: Jeder im Netz kann sich anmelden, und die Verbindung ist nicht verschlüsselt.

## Aufbau

| Teil | Wo |
|---|---|
| Oberfläche und Backend | `app/` |
| Update-Helfer für die Hosts | `helper/` |
| Installation auf dem Host | `deploy/install.sh` |
| Erster Start, `update` und Dienste im Container | `deploy/container/` |
| Paket bauen, auch lokal möglich | `deploy/build-release.sh` |
| Release bei einem Tag wie `v0.0.2` | `.github/workflows/release.yml` |
| Änderungen pro Version, daraus entsteht der Text des Releases | `CHANGELOG.md`, vor dem Tag ergänzen |

## Befehle in `app/`

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklung im Demo-Modus mit sofortiger Aktualisierung |
| `npm run check` | Typprüfung |
| `npm run lint` | Linter |
| `npm test` | Unit-Tests |
| `npm run build && npm run test:e2e` | Browser-Tests, einmalig vorher `npx playwright install webkit` |
| `npm start` | Echter Betrieb, siehe [Installation](installation.md) |

## Update-Helfer in `helper/`

Ein kleines Go-Programm, das auf jedem Proxmox-Host läuft und Container aktualisiert. Die Demo braucht es nicht. Einrichten: [Update-Helfer](update-helfer.md).

| Befehl | Zweck |
|---|---|
| `go vet ./... && go test -race ./...` | Prüfen und testen, mit nachgebauten `pct`, `vzdump`, `lvs` und `pvesm` |
| `./build.sh` | Baut alles für die Hosts nach `helper/dist` |

## Stand und nächste Schritte

Stand vom 23.12.2026. Dieser Abschnitt reicht, um in einem neuen Chat direkt weiterzumachen. Die Regeln und der volle Umfang jeder Etappe stehen in [CLAUDE.md](../CLAUDE.md).

| Etappe | Stand |
|---|---|
| 1 Übersicht, 2 Steuern | Im Demo-Modus fertig |
| 3 Update für einen Container | Fertig, am echten Proxmox geprüft: Update mit Snapshot, Zurückrollen, Neustart der App während eines Updates |
| 4 Bulk-Update | Lauf mit zwei Containern am echten Proxmox geprüft, automatisches Aufräumen dort noch offen |
| 5 Überwachung | Fertig ohne Konsole, Backup-Ampel am echten Proxmox geprüft |

Zusätzlich gebaut: „Letzte Logs“ auf der Seite jedes Containers, Installation mit einem Befehl und `update` im Container. Die Installation lief am 22.12.2026 auf einem echten Host durch.

Danach dazugekommen: **Zeitpläne** für Updates. Ein geplantes Update mit Snapshot lief am 22.12.2026 am echten Proxmox pünktlich durch (v0.0.8).

Mit v0.2.0 dazugekommen: **OS-Updates** für Container mit Debian und Ubuntu, einzeln, im Bulk-Lauf und mit eigenen Zeitplänen. Ein OS-Update lief am 23.12.2026 am echten Proxmox durch.

### Am echten Proxmox noch offen

App, Update-Helfer, Logs, Update mit Snapshot, Zurückrollen, Neustart der App während eines Updates, Lauf mit zwei Containern, Backup-Ampel, Zeitpläne und die Seite „Netzwerk“ laufen dort (v0.0.9, 22.12.2026). Es fehlt:

- Automatisches Aufräumen: Nach der eingestellten Zeit (Standard 7 Tage) müssen alte Update-Snapshots verschwinden und eigene bleiben.
- OS-Updates: Neustart des Containers, Zurückrollen, ein Zeitplan für das OS.
- Seite „Update-Helfer“: Erkennt die App ihre eigene IP? Klappt das Einrichten eines weiteren Hosts mit den Befehlen?

### So arbeitet die Seite „Update-Helfer“

| Teil | Wo |
|---|---|
| Befehle und Prüfung der Eingaben | `app/src/lib/helper-commands.ts` |
| Hosts, Adressen und Stand der Helfer (`loadHelpers`) | `app/src/lib/server/services/index.ts` |
| Seite | `app/src/routes/(app)/einstellungen/update-helfer/` |

- **Hosts** kommen aus dem Proxmox-Cluster, ihre Adresse aus `HELPERS`, sonst aus den Netzwerkeinstellungen des Hosts.
- **Veraltet?** Der Helfer nennt in `/v1/info` die Prüfsumme seines Programms (`build`). Die App vergleicht sie mit `helper.sha256` aus ihrem Release. Nennt er keine, ist er älter als dieser Vergleich.
- **Nur geprüfte Werte** kommen in einen Befehl. Der Token steht nie auf der Seite. „Token anzeigen“ verlangt das Passwort und zeigt ihn 30 Sekunden lang.

### So arbeiten die OS-Updates

| Teil | Wo |
|---|---|
| Paketlisten prüfen, Update, Neustart | `helper/system.go` |
| Auftrag `update` mit `kind: "os"` | `helper/jobs.go`, `helper/api.go` |
| Abfrage beim Helfer (`/v1/systems`) | `app/src/lib/server/services/updates.ts` |
| Reiter „OS“ | `app/src/routes/(app)/updates/` |

- **Gleicher Weg wie App-Updates:** Sicherung, Warteschlange, Zeitpläne und Zurückrollen sind dieselben, nur der Schritt „Update“ ist ein anderer.
- **Alter Helfer:** Er lehnt das Feld `kind` ab. So wird aus einem OS-Update nie ein App-Update.
- **Aktuell nur bei voller Antwort:** Fehlt eine Paketquelle, ist der Stand unbekannt.
- **Neustart** nur, wenn das System ihn verlangt oder laufende Programme noch ersetzte Bibliotheken nutzen.
- **Ein echtes `apt`** prüft nur der Test auf GitHub (`TestCheckOnARealSystem`), auf dem Mac läuft er nicht.

### So arbeitet die Seite „Netzwerk“

| Teil | Wo |
|---|---|
| Sortieren nach Netz, doppelte IPs, Suche | `app/src/lib/network.ts` |
| Laden aus Proxmox, 60 Sekunden gemerkt | `loadNetwork` in `app/src/lib/server/services/index.ts` |
| Seite | `app/src/routes/(app)/netzwerk/` |

- **Ein Netz ist Bridge plus VLAN.** Bridges mit gleichem Namen gelten auf allen Hosts als dasselbe Netz.
- **Doppelte IPs** meldet die App nur innerhalb eines Netzes, auch gegen die Adressen der Hosts.
- **Am echten Proxmox geprüft** am 22.12.2026 (v0.0.9).

### So arbeiten die Zeitpläne

| Teil | Wo |
|---|---|
| Nächster Termin mit Zeitzone und Zeitumstellung | `app/src/lib/schedules.ts` |
| Speichern, warten, ausfallen lassen | `app/src/lib/server/services/schedules.ts` |
| Auswahl der Container und Start (`launchSchedule`) | `app/src/lib/server/services/index.ts` |
| Seite „Zeitpläne“ | `app/src/routes/(app)/updates/zeitplaene/` |

- **Die Updates laufen über das Bulk-Update.** Ein Zeitplan füllt nur dessen Warteschlange.
- **Uhrzeit:** Jeder Zeitplan speichert die Zeitzone des Browsers, in dem er zuletzt gespeichert wurde. Die Uhr des Containers spielt keine Rolle.
- **Sicherung:** Steht im Zeitplan (`backup`). Ohne Sicherung läuft er nur, wenn dort „Nichts“ gewählt ist. Bei „Wie beim Dienst“ wird aus „Nichts“ ein Snapshot, bei Bind-Mounts wird aus jedem Snapshot ein Backup.
- **Warten:** Laufen andere Updates oder ein Backup auf demselben Host, versucht die App es jede Minute neu. Nach 2 Stunden fällt der Termin aus und steht auf der Startseite.
- **Kein Nachholen:** War die App zur geplanten Zeit länger als 10 Minuten aus, fällt der Termin aus.

### So arbeitet das Bulk-Update

| Teil | Wo |
|---|---|
| Warteschlange, ein Container nach dem anderen im ganzen Cluster | `app/src/lib/server/services/bulk.ts` |
| Auswahl der Snapshots, die weg können | `app/src/lib/server/services/cleanup.ts` |
| Taktgeber für beides, Prüfung vor dem Start | `app/src/lib/server/services/index.ts` |
| Seite „Updates“ | `app/src/routes/(app)/updates/`, `app/src/lib/components/BulkRunCard.svelte` |
| Löschen im Helfer, Auftragstyp `cleanup` | `helper/jobs.go` |

- **Die Warteschlange liegt in der Datenbank der App.** Startet die App neu, läuft das aktuelle Update im Helfer weiter, danach geht es mit dem nächsten Container weiter.
- **Nichts startet doppelt:** Jeder Auftrag hat eine Kennung (`ref`). Kommt sie zweimal an, liefert der Helfer den ersten Auftrag zurück.
- **Unklarer Stand hält alles an:** Antwortet der Helfer während eines Updates nicht, startet nichts Neues, bis er wieder da ist oder der Nutzer abbricht.
- **„Übersprungen“ heißt:** Das Update hat nicht begonnen, am Container hat sich nichts geändert.
- **Aufgeräumt wird nur, wenn kein Lauf aktiv ist.** Der Helfer vergisst keinen Auftrag, dessen Snapshot noch existiert.

### So arbeitet die Backup-Ampel

| Teil | Wo |
|---|---|
| Protokolle lesen und bewerten | `app/src/lib/server/services/backups.ts` |
| Prognose für den Speicher | `app/src/lib/server/services/forecast.ts` |
| Texte und Gründe | `app/src/lib/backups.ts` |
| Seite „Backups“ | `app/src/routes/(app)/backups/` |

- **Quelle sind die Protokolle von `vzdump`**, nicht die Backup-Dateien. Dafür reicht `Sys.Audit`.
- **Jedes Protokoll wird einmal gelesen**, das Ergebnis bleibt 400 Tage in der Datenbank. Der erste Blick reicht 90 Tage zurück.
- **Ungelesen heißt „unbekannt“**, nicht „kein Backup“.
- **Wird ein Dienst neu angelegt**, zählen ältere Backups mit derselben VMID nicht.
- **Die Prognose** nimmt den Median des Wachstums der letzten 30 Tage, damit ein einzelner Sprung wenig ausmacht.

### Neuer Chat

Zum Beispiel so beginnen: „Lies CLAUDE.md und docs/entwicklung.md und sag mir, was als Nächstes ansteht.“
