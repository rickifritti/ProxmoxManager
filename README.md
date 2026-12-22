# Heimnetz

Web-Oberfläche für einen Proxmox-Cluster im Heimnetz. Stand: Etappe 3, ansehen, steuern und einzelne Container aktualisieren.

## Demo auf dem MacBook

Braucht Node.js 24, aber keinen Proxmox.

```sh
cd app
npm install
npm run demo
```

Dann <http://localhost:3000> öffnen. Name `demo`, Passwort `demo`. Oben lässt sich zwischen fünf Beispielfällen wechseln.

`npm run demo:lan` macht die Demo im Heimnetz sichtbar, zum Beispiel für das iPhone. Nur zum Ansehen benutzen: Jeder im Netz kann sich anmelden, und die Verbindung ist nicht verschlüsselt.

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

Pause seit dem 22.12.2026. Dieser Abschnitt reicht, um in einem neuen Chat direkt weiterzumachen. Die Regeln und der volle Umfang jeder Etappe stehen in [CLAUDE.md](CLAUDE.md).

| Etappe | Stand |
|---|---|
| 1 Übersicht, 2 Steuern | Im Demo-Modus fertig |
| 3 Update für einen Container | Im Demo-Modus fertig, Test am echten Proxmox steht aus |
| **4 Bulk-Update** | **Als Nächstes, noch nichts gebaut** |
| 5 Überwachung | Offen |

### Noch nie am echten Proxmox getestet

App und Helfer liefen bisher nur auf dem MacBook. Empfohlen vor dem echten Einsatz von Etappe 4, für das Bauen im Demo-Modus aber nicht nötig:

1. App nach [Installation](docs/installation.md) einrichten.
2. Helfer nach [Update-Helfer](docs/update-helfer.md) auf einem Host einrichten.
3. An einem unwichtigen Container Snapshot, Update und Zurückrollen ausprobieren, und die App während eines Updates neu starten. Erst dann ist Etappe 3 laut CLAUDE.md fertig.

### Etappe 4: was zu bauen ist

- Mehrere Container per Häkchen wählen, oder „Alle mit Updates“.
- Schnellwahl für die Sicherung: „Alle mit Snapshot“, „Alle ohne“, „Meine Standards“. Der gespeicherte Standard bleibt dabei unverändert.
- Zusammenfassung vor dem Start und am Ende.
- Warteschlange: einer nach dem anderen, Thin-Pool vor jedem Container neu prüfen, bei Fehler weitermachen oder anhalten, Abbrechen nach dem laufenden Container.
- Update-Snapshots nach 7 Tagen löschen (einstellbar), höchstens einer pro Container, nie manuelle.

Fertig, wenn ein Lauf mit Erfolg, Fehler, „braucht Eingabe“ und Bind-Mount korrekt durchgeht. Vor dem Bauen kurz den Plan nennen, danach anhalten.

### Was es dafür schon gibt

| Teil | Wo |
|---|---|
| Ablauf eines Auftrags, Prüfung des Thin-Pools | `helper/jobs.go` |
| Gespeicherte Aufträge und Protokolle | `helper/store.go` |
| Erlaubte Auftragstypen und Prüfung der Eingaben | `helper/api.go` |
| Update-Logik der App, Standard-Sicherung | `app/src/lib/server/services/updates.ts`, `app/src/lib/server/db/settings.ts` |
| Demo-Helfer mit allen Ausgängen | `app/src/lib/server/helper/demo.ts` |
| Bedienung für einen Container | `app/src/lib/components/UpdatePanel.svelte` |

### Worauf Etappe 4 achten muss

- **Ein Auftrag pro Host:** Der Helfer lehnt einen zweiten mit `busy` ab. „Einer nach dem anderen“ über mehrere Hosts hinweg gibt es noch nicht.
- **Wo die Warteschlange liegt, ist noch zu entscheiden.** Sie muss einen Neustart der App überstehen. Ein einzelner Helfer kennt aber nur seinen eigenen Host.
- **Löschen fehlt im Helfer:** Dafür braucht er einen neuen festen Auftragstyp. Wie beim Zurückrollen nennt die App nur den Auftrag, nie den Namen eines Snapshots.
- **Der Helfer behält nur die letzten 200 Aufträge.** Fällt einer mit Snapshot heraus, ist nicht mehr bekannt, dass der Snapshot von der App stammt. Das vor dem Aufräumen lösen.
- **Keine Sammelausnahme für den eigenen Container:** Er bleibt in App und Helfer gesperrt.

### Neuer Chat

Zum Beispiel so beginnen: „Lies CLAUDE.md und README.md und fang mit Etappe 4 im Demo-Modus an.“
