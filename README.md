# ProxmoxManager

Web-Oberfläche für einen Proxmox-Cluster im Heimnetz. Stand: Etappe 4, ansehen, steuern und Container einzeln oder zusammen aktualisieren.

## Demo auf dem MacBook

Braucht Node.js 24, aber keinen Proxmox.

```sh
cd app
npm install
npm run demo
```

Dann <http://localhost:3000> öffnen. Name `demo`, Passwort `demo`. Oben lässt sich zwischen fünf Beispielfällen wechseln.

`npm run demo:lan` macht die Demo im Heimnetz sichtbar, zum Beispiel für das iPhone. Nur zum Ansehen benutzen: Jeder im Netz kann sich anmelden, und die Verbindung ist nicht verschlüsselt.

## Auf Proxmox installieren

Ein Befehl auf dem Proxmox-Host legt einen fertigen, ausgeschalteten Container an. Danach Netzwerk einstellen und starten. Neue Versionen holt im Container der Befehl `update`. Alles Weitere: [Installation](docs/installation.md).

Dafür muss das GitHub-Projekt öffentlich sein und ein Release haben. Ein Tag wie `v1.0.0` löst das Release aus.

| Teil | Wo |
|---|---|
| Installation auf dem Host | `deploy/install.sh` |
| Erster Start, `update` und Dienste im Container | `deploy/container/` |
| Paket bauen, auch lokal möglich | `deploy/build-release.sh` |

## Befehle in `app/`

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklung im Demo-Modus mit sofortiger Aktualisierung |
| `npm run check` | Typprüfung |
| `npm run lint` | Linter |
| `npm test` | Unit-Tests |
| `npm run build && npm run test:e2e` | Browser-Tests, einmalig vorher `npx playwright install webkit` |
| `npm start` | Echter Betrieb, siehe [Installation](docs/installation.md) |

## Update-Helfer in `helper/`

Ein kleines Go-Programm, das auf jedem Proxmox-Host läuft und Container aktualisiert. Die Demo braucht es nicht. Einrichten: [Update-Helfer](docs/update-helfer.md).

| Befehl | Zweck |
|---|---|
| `go vet ./... && go test -race ./...` | Prüfen und testen, mit nachgebauten `pct`, `vzdump`, `lvs` und `pvesm` |
| `./build.sh` | Baut alles für die Hosts nach `helper/dist` |

## Stand und nächste Schritte

Stand vom 22.12.2026. Dieser Abschnitt reicht, um in einem neuen Chat direkt weiterzumachen. Die Regeln und der volle Umfang jeder Etappe stehen in [CLAUDE.md](CLAUDE.md).

| Etappe | Stand |
|---|---|
| 1 Übersicht, 2 Steuern | Im Demo-Modus fertig |
| 3 Update für einen Container | Im Demo-Modus fertig, Test am echten Proxmox steht aus |
| 4 Bulk-Update | Im Demo-Modus fertig, Test am echten Proxmox steht aus |
| **5 Überwachung** | **Als Nächstes, noch nichts gebaut** |

Zusätzlich gebaut: „Letzte Logs“ auf der Seite jedes Containers, Installation mit einem Befehl und `update` im Container. Beides ist mit nachgebauten Proxmox-Befehlen getestet.

### Noch nie am echten Proxmox getestet

App und Helfer liefen bisher nur auf dem MacBook. Vor dem ersten echten Lauf mit mehreren Containern:

1. GitHub-Projekt öffentlich machen, ein Release auslösen und die App nach [Installation](docs/installation.md) einrichten. Auch der Installer lief noch nie auf einem echten Host.
2. Helfer nach [Update-Helfer](docs/update-helfer.md) auf einem Host einrichten.
3. An einem unwichtigen Container Snapshot, Update und Zurückrollen ausprobieren, und die App während eines Updates neu starten. Erst dann ist Etappe 3 laut CLAUDE.md fertig.
4. Danach einen Lauf mit zwei unwichtigen Containern starten und prüfen, ob alte Snapshots verschwinden und eigene bleiben.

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

### Neuer Chat

Zum Beispiel so beginnen: „Lies CLAUDE.md und README.md und fang mit Etappe 5 im Demo-Modus an.“
