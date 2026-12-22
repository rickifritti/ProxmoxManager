# Proxmox-Oberfläche

Eine moderne, intuitive Web-Oberfläche für einen Proxmox-Cluster im Heimnetz. Sie ersetzt das Original nicht komplett, sondern macht den Alltag schnell und angenehm: sehen, ob alles läuft, Dienste steuern, Container sicher updaten. Seltene Aufgaben bleiben im Original.

**Leitgedanke:** Die Oberfläche ist um das herum gebaut, was der Nutzer tun will, nicht um die Technik.

## Arbeitsweise

- Sprache der Oberfläche und der Antworten: Deutsch. Code und Bezeichner: Englisch.
- Baue immer nur die aktuelle Etappe (siehe unten). Danach anhalten, Ergebnis zeigen, auf Freigabe warten.
- Vor jeder Etappe kurz den Plan nennen. Bei Unklarheiten fragen, nicht raten.
- Entwickelt wird auf einem MacBook. Alles muss dort ohne echten Proxmox laufen (Demo-Modus).
- Führe nie von dir aus Befehle auf den echten Proxmox-Hosts aus. Gib sie dem Nutzer mit Erklärung.
- Verhalten von Proxmox-API, `pct`, `vzdump` und Community Scripts in der aktuellen Doku oder im Quellcode prüfen, nicht aus dem Gedächtnis annehmen.

## Umgebung

- Ein Proxmox-Cluster mit mehreren Hosts, überall Version 9.x (bestätigt am 22.12.2026). VMIDs sind im Cluster eindeutig.
- Container liegen auf LVM-Thin auf internen SSDs.
- Viele Container stammen aus den Community Scripts (community-scripts/ProxmoxVE).
- Kein Home Assistant und keine Push-Meldungen. Ergebnisse stehen in der App.
- Aufruf nur per IP-Adresse, kein eigener Name im Netz. Die App macht HTTPS selbst.
- Zugriff nur aus dem Heimnetz oder per VPN.

## Architektur

```
Browser (MacBook, iPhone)
   | HTTPS
App-Container (LXC): SvelteKit (Oberfläche + Backend) + SQLite
   |-- API-Token --> Proxmox-API         Status, Start, Herunterfahren, Neustart, Stopp
   '-- Aufträge ---> Update-Helfer       Snapshot, Backup, Update, Rollback

Update-Helfer: läuft direkt auf jedem Proxmox-Host (systemd)
```

| Teil | Technik | Aufgabe |
|---|---|---|
| `app/` | SvelteKit, TypeScript, Tailwind, SQLite | Oberfläche, Login, Einstellungen, Zeitpläne |
| `helper/` | Go, ein einzelnes Binary | Update-Aufträge auf dem Host ausführen |

Der Helfer ist nötig, weil die Proxmox-API keine Befehle in Containern ausführen kann. Er speichert Auftragsstand und Logs selbst. Startet die App neu, läuft das Update weiter, und die App holt den Stand danach ab.

Für Proxmox und Helfer gibt es je eine Schnittstelle mit zwei Umsetzungen: echt und Demo. `DEMO=1` startet alles mit realistischen Beispieldaten, inklusive Fehlerfällen.

## Sicherheit (nicht verhandelbar)

- API-Token und Helfer-Zugang bleiben im Backend. Sie gelangen nie in den Browser, ins Log oder ins Git-Repo.
- Eigener Proxmox-Nutzer mit minimalen Rechten. Etappe 1 nur lesend: `VM.Audit`, `Sys.Audit`, `Datastore.Audit`. Ab Etappe 2 zusätzlich `VM.PowerMgmt`.
- Backup-Dateien sind mit diesen Leserechten nicht sichtbar, Proxmox lässt sie ohne Fehler weg. Das muss die App sagen, statt „kein Backup“ zu melden.
- Login mit sicher gehashtem Passwort, Session-Cookie (`HttpOnly`, `Secure`, `SameSite=Strict`), CSRF-Schutz und Limit für Fehlversuche.
- TLS-Zertifikate prüfen. Selbstsignierte Zertifikate über hinterlegte CA oder Fingerprint, nicht durch Abschalten der Prüfung.
- Der Helfer nimmt **nur feste Auftragstypen** an, niemals freie Befehle. Jeder Parameter wird streng geprüft (VMID ist eine Zahl und existiert).
- Der Helfer ruft Programme mit Argumentliste auf und baut keine Shell-Strings aus Eingaben.
- Der Helfer lauscht nur auf der internen Adresse, mit TLS und eigenem Token. Per Firewall darf nur der App-Container zugreifen.
- Die App darf ihren eigenen Container nie updaten oder stoppen. Das wird in App **und** Helfer gesperrt. Die eigene VMID steht in `OWN_VMID` und ist Pflicht.

## Bedienung und Look

- Startseite beginnt mit einer Antwort: „Alles läuft“ oder „2 Dinge brauchen dich“.
- Dienste mit Name, Icon und Link statt VM-Nummern. Die VMID steht nur klein dabei.
- Cmd+K / Strg+K öffnet eine Suche für alles, auch Aktionen („jelly neu“ findet „Jellyfin neu starten“).
- Eine Seite pro Dienst: Zustand, Verlauf, Backups, Aktionen untereinander, keine Tab-Sammlung.
- Fehler in Klartext mit passendem Knopf. Die Originalmeldung ist aufklappbar.
- Ruhig und aufgeräumt, große Karten, klare Schrift, hell und dunkel. Umschaltbare Technik-Ansicht mit mehr Werten.
- Farbe nur mit Bedeutung: Grün läuft, Gelb braucht Aufmerksamkeit, Rot ist kaputt. Zusätzlich immer Text oder Icon.
- Muss am iPhone genauso gut funktionieren. Als Web-App installierbar.
- Hartes Stoppen und Zurückrollen immer mit Rückfrage, die die Folge nennt.
- Container-Neustart nie über `status/reboot`: Proxmox beendet den Container nach 60 Sekunden hart. Die App fährt herunter und startet dann.

## Update-Funktion

### Erkennung

- Container der Community Scripts erkennen: Tag `community-script` oder `proxmox-helper-scripts` und vorhandenes `/usr/bin/update`.
- Verfügbare Updates: installierte Version (Datei `~/.<app>` im Container) mit dem neuesten GitHub-Release vergleichen. Ergebnisse zwischenspeichern, um das GitHub-Limit zu schonen. Unklar heißt „unbekannt“, nicht „aktuell“.
- Als Vorlage ansehen, nicht blind übernehmen: `tools/pve/update-apps.sh` im Community-Repo.

### Sicherung pro Container

Drei Stufen: **Snapshot**, **Backup**, **Nichts**.

- Update-Häkchen und Sicherung sind getrennt einstellbar.
- Die Wahl wird pro Container gespeichert und lässt sich für einen einzelnen Lauf ändern, ohne den Standard zu verändern.
- Neue Container starten mit „Snapshot“.
- Schnellwahl: „Alle mit Snapshot“, „Alle ohne“, „Meine Standards“.
- Container mit Bind-Mounts können keinen Snapshot: Option sperren, Grund anzeigen, „Backup“ vorschlagen. Hinweis, dass der eingebundene Ordner nicht im Backup ist.

### Ablauf für einen Container

1. **Prüfen:** Container läuft, kein anderer Auftrag aktiv, Thin-Pool unter dem Grenzwert (Standard 85 %, Daten **und** Metadaten).
2. **Sichern:** je nach Einstellung `pct snapshot` (Name `vor-update-JJJJMMTT-HHMM`) oder `vzdump`. Schlägt die Sicherung fehl, startet das Update nicht.
3. **Update:** `update` im Container über `pct exec` mit `PHS_SILENT=1` und `TERM=dumb`. Shell passend zum System (`bash`, bei Alpine `ash`). Mit Zeitlimit.
4. **Funktionscheck:** Antwortet der Dienst wieder? Die Adresse ist pro Container einstellbar.
5. **Ergebnis:** Status speichern und in der App anzeigen.

- Log live im Browser (Server-Sent Events), danach weiter abrufbar.
- Exit-Code 75 bedeutet „braucht Eingabe“ und ist kein Fehler: als „Bitte selbst machen“ anzeigen.
- Bei einem Fehler nie automatisch zurückrollen, sondern den Knopf „Zurückrollen“ anbieten.
- Zurückrollen warnt: Alle Daten seit dem Snapshot gehen verloren.
- Wurde ohne Sicherung aktualisiert, gibt es keinen Zurückrollen-Knopf, und das steht klar da.
- Wird der Helfer mitten im Auftrag beendet, gilt der Auftrag als „unterbrochen“. Er startet nicht von selbst neu.

### Bulk-Update

- Container per Häkchen wählen oder „Alle mit Updates“.
- Zusammenfassung vor dem Start: „4 Updates, 2 mit Snapshot, 1 mit Backup, 1 ohne Sicherung“.
- Einer nach dem anderen. Der Thin-Pool wird vor jedem Container neu geprüft.
- Einstellbar: bei Fehler weitermachen oder anhalten. Abbrechen stoppt nach dem laufenden Container.
- Eine Zusammenfassung am Ende in der App: „8 aktualisiert, 1 übersprungen, 1 fehlgeschlagen“.

### Aufräumen

- Update-Snapshots nach 7 Tagen löschen (einstellbar), höchstens einer pro Container.
- Nur Snapshots löschen, die diese App selbst angelegt und gespeichert hat. Nie manuelle.

## Etappen

### Etappe 1: Übersicht, nur lesend
- Projektgerüst, Demo-Modus, Login
- Startseite, Dienste-Karten, Detailseite, Thin-Pool-Anzeige
- Name, Icon, Link und Favorit pro Dienst einstellbar

**Fertig, wenn:** Alles im Demo-Modus auf MacBook und iPhone-Breite gut bedienbar ist und die App mit rein lesendem Token echte Daten zeigt.

### Etappe 2: Steuern
- Start, Herunterfahren, Neustart, Stopp mit Rückfrage
- Cmd+K-Suche, Anzeige laufender Tasks

**Fertig, wenn:** Aktionen sofort sichtbar reagieren und Fehler verständlich ankommen.

### Etappe 3: Update für einen Container
- Update-Helfer mit Installationsanleitung und systemd-Dienst
- Snapshot, Backup oder nichts, Live-Log, Funktionscheck, Zurückrollen
- Seite pro Host: CPU, RAM, Speicher, Netzwerk (Schnittstellen und Verlauf), Dienste auf dem Host
- Netzwerk pro Container und VM: Schnittstellen, IP, MAC, Bridge, VLAN, Firewall, Datenverkehr

**Fertig, wenn:** Snapshot, Update und Zurückrollen an einem unwichtigen Testcontainer sauber laufen und ein Neustart der App das Update nicht unterbricht.

### Etappe 4: Bulk-Update
- Auswahl, Schnellwahl, Warteschlange, Zusammenfassung
- Automatisches Aufräumen

**Fertig, wenn:** Ein Lauf mit Erfolg, Fehler, „braucht Eingabe“ und Bind-Mount korrekt durchgeht.

### Etappe 5: Überwachung
- Backup-Ampel: Welcher Dienst hat seit Tagen kein Backup?
- Prognose, wann der Speicher voll ist
- Konsole im Browser

### Später
- Neuer Container in 3 Schritten (Vorlage, Name, Größe S/M/L)
- Zeitpläne, Netzplan

## Tests

- Automatische Tests für Prüfung der Eingaben, Warteschlange, Sicherungswahl, Exit-Codes, Sperre des eigenen Containers und Aufräumen.
- Der Helfer wird mit nachgebauten Befehlen (`pct`, `vzdump`, `lvs`) getestet, nie gegen den echten Host.
- Vor dem Ende jeder Etappe: Tests, Typprüfung und Linter laufen fehlerfrei.
