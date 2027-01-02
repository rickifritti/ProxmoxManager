# Entwicklung

Für alle, die am Code arbeiten. Zum Benutzen der App reicht die [README](../README.de.md). `README.md` ist dieselbe Seite auf Englisch, ändere immer beide.

## Demo auf dem MacBook

Braucht Node.js 24, aber keinen Proxmox.

```sh
cd app
npm install
npm run demo
```

Dann <http://localhost:3000> öffnen. Name `demo`, Passwort `demo`. Oben lässt sich zwischen verschiedenen Beispielfällen wechseln.

Benachrichtigungen verschickt die Demo nicht wirklich. Mit `DEMO_NTFY=1 npm run demo` schon.

`npm run demo:lan` macht die Demo im Heimnetz sichtbar, zum Beispiel für das iPhone. Nur zum Ansehen benutzen: Jeder im Netz kann sich anmelden, und die Verbindung ist nicht verschlüsselt.

## Aufbau

| Teil | Wo |
|---|---|
| Oberfläche und Backend | `app/` |
| Update Agent für die Hosts | `helper/` |
| Installation auf dem Host | `deploy/install.sh` |
| Erster Start, `update` und Dienste im Container | `deploy/container/` |
| Paket bauen, auch lokal möglich | `deploy/build-release.sh` |
| Entwurf des Releases bei einem Tag wie `v0.0.2` oder `v0.1.0-beta.1` | `.github/workflows/release.yml` |
| Release prüfen, signieren und veröffentlichen | `deploy/sign.mjs` |
| Änderungen pro Version, daraus entsteht der Text des Releases | `CHANGELOG.md`, vor dem Tag ergänzen |

## Befehle in `app/`

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklung im Demo-Modus mit sofortiger Aktualisierung |
| `npm run check` | Typprüfung |
| `npm run lint` | Linter |
| `npm test` | Unit-Tests |
| `npm run build && npm run test:e2e` | Browser-Tests, einmalig vorher `npx playwright install webkit`. Nur eine Hälfte: `E2E_PART=mac` oder `E2E_PART=iphone` davor |
| `npm start` | Echter Betrieb, siehe [Installation](installation.md) |

## Tests auf GitHub

`.github/workflows/tests.yml` läuft bei jedem Push auf `main` und bei jedem Pull Request, nur mit Leserechten:

| Job | Was läuft |
|---|---|
| `app` | Typprüfung, Linter und Unit-Tests |
| `agent` | `go vet` und `go test -race` |
| `scripts` | ShellCheck für alle Skripte |
| `browser (mac)`, `browser (iphone)` | Build und Browser-Tests, je Gerät ein eigener Computer |

Ein neuer Browser-Test braucht in `app/playwright.config.ts` zwei Einträge mit freien Ports. Namen mit `mac-` laufen in der Hälfte `mac`, alle anderen in `iphone`.

## Sprachen

Alle Texte liegen in `app/src/lib/i18n/`, ein Ordner pro Sprache. Deutsch ist die Vorlage.

So kommt eine Sprache dazu:

1. Ordner `en` kopieren, zum Beispiel nach `fr`, und die Texte darin übersetzen.
2. In `fr/index.ts` Name, `locale` und Monatsform anpassen, in den Dateien mit Mehrzahl `pluralOf('fr')`.
3. In `i18n/index.ts` bei `languages` eintragen.
4. Dasselbe für die Konsole: in `deploy/install.sh`, `deploy/container/texts.sh`, `deploy/container/texts.mjs` und `helper/deploy/install.sh` die englischen Texte kopieren, übersetzen und die Sprache oben eintragen.

Auswahl in den Einstellungen, Erkennung über den Browser, Zahlen und Daten folgen von selbst. Fehlt ein Text, meldet es `npm run check`, bei der Konsole `npm test`. Die Website hat ihre eigenen Texte und geht auch ohne die neue Sprache.

- **Neuer Text:** erst in `de`, dann in jeder anderen Sprache. Im Code mit `t()` holen, nie fest oben in einem Modul, sonst gilt auf dem Server eine Sprache für alle.
- **Ganze Sätze:** Texte mit Werten sind Funktionen, weil die Reihenfolge der Wörter je Sprache anders ist. Mehrzahl mit `pluralOf`, es kann auch mehr als zwei Formen.
- **Text zum Merken:** Was in der Datenbank oder länger im Speicher liegt, nie als fertigen Satz ablegen. `keep((texts) => …)` aus `i18n/kept.ts` merkt sich Stelle und Werte, `show()` übersetzt erst beim Anzeigen. Wer eine so gemerkte Stelle umbenennt, macht alte Einträge zu „unbekannt“.
- **Sprache in der Konsole:** Der Installer fragt danach und legt sie im Container in `/etc/proxmoxmanager/language` ab. Fehlt die Datei, ist es Deutsch, denn bis v1.0.0 gab es nichts anderes. Beim Update Agent gibt die App sie im Befehl mit (`APP_LANGUAGE`). Einträge im Systemlog sind immer Englisch.
- **Sprache pro Anfrage:** `app/src/lib/server/language.ts`. Arbeit im Hintergrund läuft mit `inBackground` in einer festen Sprache.

## Update Agent in `helper/`

Ein kleines Go-Programm, das auf jedem Proxmox-Host läuft und Container aktualisiert. Die Demo braucht es nicht. Einrichten: [Update Agent](update-agent.md).

| Befehl | Zweck |
|---|---|
| `go vet ./... && go test -race ./...` | Prüfen und testen, mit nachgebauten `pct`, `vzdump`, `lvs` und `pvesm` |
| `./build.sh` | Baut alles für die Hosts nach `helper/dist` |

## Neue Version veröffentlichen

Ergänze zuerst in `CHANGELOG.md` den Abschnitt der Version, mit einem Teil je Sprache. Englisch steht oben:

```md
## v1.1.0

### English

#### New

- …

### Deutsch

#### Neu

- …
```

Die App zeigt nur den Teil in der eigenen Sprache. Überschriften mit `###` sind deshalb nur für die Sprachen da, und vor der ersten steht kein Text. Fehlt eine Sprache, bricht das Release ab.

**1. Tag hochladen.** GitHub testet und baut dann das Paket und legt das Release als Entwurf an. Das dauert einige Minuten. Einen Entwurf sieht niemand außer dir.

```sh
# MacBook
git tag v1.0.0
git push origin v1.0.0
```

**2. Signieren.** Das Skript baut dieselbe Version noch einmal auf dem Mac und vergleicht jede Datei mit dem Entwurf. Nur wenn alles gleich ist, fragt es nach der Passphrase, signiert und veröffentlicht.

```sh
# MacBook
node deploy/sign.mjs release v1.0.0
```

### Beta veröffentlichen

Genauso, nur mit einem Tag wie `v1.4.0-beta.1`. Er darf auf einem anderen Branch als `main` liegen:

```sh
# MacBook
git tag v1.4.0-beta.1
git push origin v1.4.0-beta.1
# wenn der Entwurf fertig ist:
node deploy/sign.mjs release v1.4.0-beta.1
```

- **Text:** Ohne eigenen Abschnitt im `CHANGELOG.md` nimmt die Beta den der fertigen Version, hier `## v1.4.0`.
- **Auf GitHub** steht sie als „Pre-release“, nie als „Latest“. Sehen kann sie jeder. Angeboten bekommt sie nur, wer in der App die Betas eingeschaltet hat, und das geht ab v1.3.3.
- **Fehler gefunden:** Eine veröffentlichte Beta lässt sich nicht mehr ändern. Nimm die nächste Nummer.
- **Datenbank:** Eine Migration, die in einer Beta war, darf sich danach nicht mehr ändern. Es kommt nur eine neue dazu.

### Schlüssel für die Releases

| Teil | Wo |
|---|---|
| Geheimer Schlüssel, mit Passphrase verschlüsselt | `~/.config/proxmoxmanager/release-key.json` auf dem Mac, Kopie im Passwortmanager |
| Öffentlicher Schlüssel | `deploy/container/release-key.txt` |
| Prüfen beim Update der App | `deploy/container/signature.mjs` |
| Prüfen auf dem Host, vor dem Update Agent | im Befehl aus `app/src/lib/helper-commands.ts` |

- **Signiert** wird `SHA256SUMS`. Darin stehen die Version und die Prüfsumme jeder Datei, die installiert wird. Die Signatur liegt daneben in `SHA256SUMS.sig`.
- **Es zählt der Schlüssel der laufenden Version**, nie einer aus dem Download.
- **Die erste Installation** schützt das nicht: Sie lädt auch `install.sh` von GitHub. Der Schutz gilt ab dann für jedes Update.
- **Bis v1.2.1** prüfen die Apps nur die Prüfsumme. Deshalb gibt es die Dateien `.sha256` weiter.
- **Neuer Schlüssel:** Ein Release, das noch mit dem alten signiert ist, bringt beide mit, den alten in der ersten Zeile. Ab dem Release danach steht der neue oben und signiert. Wer das Release dazwischen auslässt, kann danach nicht mehr per Klick aktualisieren.
- **Schlüssel verloren:** Dann nimmt keine App mehr ein Update an, und alle müssen neu installieren. Deshalb gehören Datei und Passphrase in den Passwortmanager.

Die Go-Version steht fest in `helper/go.mod`. Eine neue ändert den Agent, und alle Hosts brauchen dann ein Update.

`update` nimmt nur höhere Versionen. Das Projekt muss dafür öffentlich bleiben.

## Bausteine prüfen

Jeden Montag sucht GitHub nach bekannten Lücken in allem, woraus ein Release besteht (`.github/workflows/components.yml`). Dasselbe läuft, wenn sich an den Bausteinen etwas ändert. Von Hand:

```sh
# MacBook
node deploy/check-components.mjs
```

| Baustein | Version steht in | Quelle |
|---|---|---|
| npm-Pakete | `app/package-lock.json` | `npm audit` |
| Node.js im Release | `deploy/build-release.sh`, Zeile `NODE=` | nodejs.org |
| Go | `helper/go.mod`, Zeile `toolchain` | go.dev |
| Code des Update Agents | `helper/` | `govulncheck` |

- **Gibt es etwas zu tun, schlägt der Lauf fehl.** GitHub schickt dir dann eine E-Mail. Die Tabelle mit Schwere und Frist steht in der Zusammenfassung des Laufs.
- **Fristen:** Sie stehen in [SECURITY.de.md](../SECURITY.de.md#wie-schnell-eine-korrektur-kommt), auf Englisch in [SECURITY.md](../SECURITY.md#how-quickly-a-fix-arrives) und im Skript. Ändere immer alle drei Stellen.
- **Ob eine Lücke schon ausgenutzt wird,** prüft das Skript nicht. Schau dafür in die [Liste der CISA](https://www.cisa.gov/known-exploited-vulnerabilities-catalog).
- **„Nicht geprüft“** heißt, dass eine Quelle nicht geantwortet hat. Auch dann schlägt der Lauf fehl. Starte ihn später noch einmal.
- **Pause:** GitHub schaltet Läufe nach Zeitplan ab, wenn sich im Projekt 60 Tage nichts ändert. Einschalten geht unter „Actions“.
- **SBOM:** `deploy/sbom.mjs` schreibt die Liste aller Bausteine, `build-release.sh` legt sie zum Release. Sie enthält kein Datum, weil `sign.mjs` sie noch einmal baut und vergleicht.

## Website

Die Website liegt auf <https://undryx.com/>, Englisch oben und Deutsch darunter in `de/`. Sie hat ein eigenes Projekt und gehört nicht mehr zu diesem Repository. Die Bilder ihrer Demo nimmt sie aus dieser App auf, die Anleitungen aus `docs/`.

## Bilder der README

Sie liegen je Sprache in `docs/bilder/readme/`. Ein Skript nimmt sie auf dem Mac aus der Demo auf, in `app/`, das dauert etwa eine halbe Minute:

```sh
npm run build && npm install --no-save sharp && node scripts/readme-shots.mjs en
```

Ohne `en` am Ende macht es die Bilder aller Sprachen. Mit `still` am Ende lässt es die Animation, wie sie ist, dann dauert es nur ein paar Sekunden. Die Überschriften auf den Kacheln stehen oben im Skript. Das Aussehen folgt der Website: einfarbige Flächen und echte Ausschnitte der App.

## Bilder der Anleitungen

Sie liegen in `docs/bilder/anleitungen/`, bisher nur auf Deutsch. So nimmst du sie in `app/` neu auf, das dauert ein paar Sekunden:

```sh
npm run build && npm install --no-save sharp && node scripts/guide-shots.mjs de
```

## Logos der Apps und App-Symbol

Bekannte Apps zeigen ihr Logo, alle anderen ein Zeichen. Wählst du beim Dienst selbst ein Zeichen, gilt das.

| Was | Wo |
|---|---|
| Welcher Name zu welcher App gehört | `app/src/lib/server/services/known-apps.ts` |
| Farben der Logos und Zeichen | `app/src/lib/service-marks.ts` |
| Formen der Logos, die schreibt ein Skript | `app/src/lib/assets/logos.svg` |

So kommt ein Logo dazu:

1. In `app/scripts/make-logos.mjs` bei `wanted` den Namen eintragen, den [Simple Icons](https://simpleicons.org) benutzt.
2. In einem leeren Ordner `npm pack simple-icons` ausführen und das Paket entpacken. Dann in `app/` das Skript mit diesem Ordner starten: `node scripts/make-logos.mjs <Ordner>`.
3. Die ausgegebene Farbe in `service-marks.ts` eintragen und die App in `known-apps.ts`, überall mit demselben Namen.

Hat ein Logo eine eigene Lizenz, bricht das Skript ab, bis unter `makers` steht, von wem es ist. Das gehört dann auch in den Abschnitt „Lizenz“ beider README.

Das App-Symbol ist seit v1.4.1 dasselbe wie in der iPhone-App: das Schild mit dem Ring in den Farben der Status. `app/static/icon.svg` ist für den Tab im Browser und zugleich die Vorlage für die PNG-Dateien daneben. Es füllt die ganze Fläche, die Ecken runden die Geräte ab. So entstehen sie in `app/` neu:

```sh
npm install --no-save sharp && node -e "for (const [name, size] of [['icon-512', 512], ['icon-192', 192], ['apple-touch-icon', 180]]) require('sharp')('static/icon.svg').resize(size).flatten().png().toFile('static/' + name + '.png')"
```

Die Website hat Kopien davon in `static/`.

Geräte merken sich ein Symbol unter seiner Adresse. Ändert es sich, zähle deshalb in `app/src/app.html` und `app/static/manifest.webmanifest` die Zahl hinter `?v=` hoch.

## Stand und nächste Schritte

Stand vom 27.12.2026 (v1.3.1). Die Tabelle gilt für v1.0.0. Was danach kam und was noch zu prüfen ist, steht in den Abschnitten darunter. Dieser Abschnitt reicht, um in einem neuen Chat direkt weiterzumachen.

| Bereich | Am echten Proxmox geprüft |
|---|---|
| Installation, `update`, Übersicht, Logs, Netzwerk, Backup-Ampel | Ja |
| App-Updates mit Snapshot, einzeln und mehrere nacheinander, Zurückrollen, Neustart der App während eines Updates | Ja |
| OS-Updates, einzeln und nach Zeitplan | Ja |
| Zeitpläne für Apps | Ja |
| Verlauf der Zeitpläne | Ja |
| Undryx Server per Klick aktualisieren | Ja, von v0.7.0 auf v0.8.0 |
| Balken und Schritte bei laufenden Updates | Ja |
| Profi-Ansicht mit Sicherheitslücken | Ja |
| Updates der Proxmox-Hosts anzeigen | Ja, beide Hosts erscheinen. Zahl der Pakete und „Neustart offen“ nicht gezielt geprüft |
| Automatisch zurückrollen nach einem geplanten Update | Ja, am 25.12.2026 mit einem absichtlich angehaltenen Dienst |
| Seite „Update Agent“: beide Hosts aktualisieren, Agent entfernen und neu anlegen | Ja, Cluster mit zwei Hosts |
| Alte Update-Snapshots automatisch löschen | Ja, mit der Einstellung 1 Tag |
| Snapshots von Updates unter „Backups“ | Ja |
| Seite „Backups“ mit Ring, Zeitstrahl und Strichen pro Tag | Ja |
| Seite „Aufgaben“ mit Gründen, Filtern und zusammengefassten Backups | Ja |
| Übersicht mit Ring, Feldern und Lichtlinien | Ja |
| „Darf aus sein“ und „Kein Backup nötig“ direkt an der Meldung | Ja |
| „Updates“ und „Speicher“ mit Ring und Lichtlinien | Ja |
| Neustart eines Containers nach einem OS-Update, Zurückrollen eines OS-Updates | Nicht gezielt geprüft |
| Benachrichtigungen über ntfy: Einrichten, Testnachricht, Meldung bei einem echten Ausfall | Ja |
| Zuverlässiger Push über längere Zeit | Bisher ja, mehrere Meldungen angekommen (Stand 23.12.2026) |

Eine Konsole für Container ist bewusst nicht eingebaut.

### Anmeldung (seit v1.3.0)

| Teil | Wo |
|---|---|
| Codes vom Handy und Wiederherstellungscodes | `app/src/lib/server/auth/second-factor.ts` |
| Ablauf der Anmeldung in zwei Schritten, Sperren, Log | `app/src/lib/server/auth/login.ts` |
| Sessions, Geräte, Zustand zwischen Passwort und Code | `app/src/lib/server/auth/sessions.ts` |
| Seite „Konto“ | `app/src/routes/(app)/konto/`, `FactorDialog.svelte`, `PasswordDialog.svelte` |

- **Zwischen Passwort und Code** gibt es noch keine Session, nur ein eigenes Cookie für 10 Minuten.
- **Falsche Codes** zählen für die Adresse und für den Nutzer. Das richtige Passwort setzt die Zahl nicht zurück.
- **Jeder Code gilt nur einmal.** Von den Wiederherstellungscodes speichert die App nur Hashes. Das Geheimnis für die Codes vom Handy steht lesbar in der Datenbank, weil die App damit rechnen muss.
- **Ändern** lässt sich der zweite Faktor nur mit Passwort und Code, oder in der Konsole des Containers.
- **Der QR-Code** entsteht in der App selbst, mit dem Paket `uqr`.
- **Demo:** Nach einem Neustart gilt wieder `demo`, ohne zweiten Faktor.
- **Abmelden nach 7 Tagen ohne Nutzung (ab v1.3.1):** `used_at` in der Tabelle `sessions`. Es zählen Seitenaufrufe und Änderungen (`hooks.server.ts`) sowie Klicks, Tasten, Scrollen und das Zurückholen der Seite (`lib/use.ts`, höchstens alle 5 Minuten). `seen_at` ist etwas anderes: Das ändert auch eine Seite, die sich nur selbst aktualisiert.

Am echten Proxmox geprüft (26.12.2026): Zwei-Faktor-Anmeldung mit einer echten Authenticator-App, Geräte abmelden. Nicht gezielt geprüft: Anmelden mit einem Wiederherstellungscode, Ausschalten in der Konsole.

### Token je Host (seit v1.3.0)

- **Jeder Agent macht seinen eigenen Token.** Die App liest sie aus `HELPER_TOKENS`. Hosts ohne Eintrag dort nutzen weiter den gemeinsamen aus `HELPER_TOKEN`.
- **Eintragen** macht `deploy/container/agent.sh`, im Container der Befehl `undryx-agent`. Braucht kein Host den gemeinsamen Token mehr, entfernt er ihn.
- **Die App zeigt keinen Token mehr an.** Er geht nur vom Host in die Konsole des Containers.

Am echten Proxmox geprüft (26.12.2026): Eigener Token je Host. Nicht gezielt geprüft: Danach fehlt `HELPER_TOKEN` in `/etc/proxmoxmanager/env`.

### OS-Updates des eigenen Containers (seit v1.3.0)

| Teil | Wo |
|---|---|
| Nachsehen, als Systemdienst im Container | `deploy/container/packages.sh`, `proxmoxmanager-packages.path` und `.service` |
| Anfragen, lesen, einordnen | `app/src/lib/server/services/own-system.ts` |
| Anzeige | `OwnSystem.svelte` (Updates), `OwnPackages.svelte` (Seite des Dienstes) |

- **Der Update Agent ist nicht beteiligt.** Er fasst den Container der App weiter nie an.
- **Die App fragt nur.** Sie legt die leere Datei `packages-request` in ihren Datenordner, wenn die letzte Antwort älter als 6 Stunden ist oder seitdem etwas installiert wurde. Der Systemdienst installiert nichts.
- **Eigenes Feld:** Der Stand steht in `HomeData.ownSystem`, nicht in `service.os`. Alles mit `service.os` kann die App aktualisieren, auch nach Zeitplan.
- **Eigene Regeln für die Zeilen von `apt-get`:** Sie stehen auch in `helper/system.go`. Ändere immer beide Stellen.
- **Lücken in der Profi-Ansicht (ab v1.3.1):** `packages.sh` schreibt auch die Quellpakete auf, nachgeschlagen wird wie bei den anderen Containern in `vulnerabilities.ts`. Fehlen die Quellen, weil die letzte Antwort noch von v1.3.0 ist, fragt die App einmal neu.

Am echten Proxmox geprüft (26.12.2026): Die wartenden Pakete stehen unter „Updates“ > „OS“. Nicht gezielt geprüft: Nach `apt upgrade` in der Konsole wird daraus „aktuell“.

### Neu in v1.3.1

- Lücken in der Profi-Ansicht auch beim eigenen Container, siehe [OS-Updates des eigenen Containers](#os-updates-des-eigenen-containers-seit-v130)
- Info-Knopf „Was darf der Agent?“
- Abmelden nach 7 Tagen ohne Nutzung
- Wöchentliche Prüfung und Liste der Bausteine, siehe [Bausteine prüfen](#bausteine-prüfen)
- Sicherheitskorrektur im Update Agent: Beim App-Update kommt der Ordner für das leere `clear` von `mktemp -d`, und der Zeitstempel liegt in `/run`. In `/tmp` darf jeder Nutzer eines Containers schreiben. Deshalb nie einen festen Namen dort benutzen, `TestUpdateIgnoresPreparedFolder` prüft das. Alle Hosts brauchen das Update des Agents.

Am echten Proxmox geprüft (27.12.2026): Update per Klick von v1.3.0 mit Prüfung der Signatur, Update Agent auf beiden Hosts, danach ein App-Update in einem Container. Nicht gezielt geprüft: Lücken des eigenen Containers, Info-Knopf, Abmelden nach 7 Tagen.

### Was der Agent darf (ab v1.3.1)

- **Info-Knopf:** `AgentRights.svelte` auf der Seite „Update Agent“, Befehle in `app/src/lib/agent-rights.ts`, Texte in `i18n/*/agent.ts` unter `rights`.
- **Ändert sich, was der Agent aufruft,** passe die Liste an. `agent-rights.test.ts` vergleicht sie mit `helper/*.go` und schlägt sonst fehl.
- **Rechte des API-Schlüssels** liest die App aus `/access/permissions`, weil man sie in Proxmox ändern kann.

### Signierte Releases (seit v1.3.0)

Wie es geht, steht unter [Schlüssel für die Releases](#schlüssel-für-die-releases).

Am echten Proxmox geprüft (26.12.2026): v1.3.0 signiert und veröffentlicht, Update per Klick von v1.2.1. Seit dem Update auf v1.3.1 (27.12.2026) ist auch bestätigt, dass die App die Signatur prüft und annimmt.

### Härtung (v1.2.1)

- Der Agent bricht Befehle ab, die mehr als 16 MB ausgeben (`helper/runner.go`)
- Der Befehl für den Agent prüft die Prüfsumme des Pakets, seit v1.3.0 auch die Signatur
- Anmeldungen und Sperren stehen im Log (`app/src/lib/server/auth/login.ts`), auf Englisch, damit andere Programme sie auswerten können
- Häufige Passwörter werden abgelehnt (`common-passwords-list.ts`)
- GitHub Actions sind auf einen genauen Commit festgelegt. Für eine neue Version den Commit und die Zahl dahinter ändern
- Die Dateien eines Releases lassen sich nicht mehr austauschen. Stimmt etwas nicht, braucht es eine neue Version

Am echten Proxmox geprüft (26.12.2026): Update per Klick, Agent auf beiden Hosts, Anmeldungen im Log, Updates der Dienste.

### Neues Design (seit v1.2.0)

- Logos der Apps, Dienst und Host als eine Karte, Netzwerk und Anmeldung im selben Stil
- Farben mit kleiner Vorschau, neu sind Blau und Violett
- Vorschau der Nachrichten aufs Handy, Hilfe auch für Android und Windows
- Neues App-Symbol, der Ring füllt sich beim Öffnen
- Neue Bilder für Website, README und Anleitungen

Am echten Proxmox geprüft (26.12.2026): Update per Klick von v1.0.0 über v1.1.0 auf v1.2.0, Logos und Seiten mit echten Daten.

Noch zu prüfen:

- Neues App-Symbol auf dem iPhone, nach dem Entfernen und neu Hinzufügen.
- An echten Geräten: Android mit Zertifikat, Startbildschirm und ntfy, Windows mit Zertifikat. In Firefox ist das neue Design nicht getestet.

Zeigen Website und README etwas, das erst mit der nächsten Version kommt, lade zuerst den Tag hoch und `main` erst, wenn das Release da ist.

### Neuer Name (seit v1.4.1)

Aus ProxmoxManager wurde **Undryx Server**, die iPhone-App heißt **Undryx**. Neue Installationen bekommen auch den Container, die Rolle, den Nutzer und das Zertifikat mit dem neuen Namen.

Diese Namen dürfen sich nicht ändern, weil installierte Server daran hängen:

| Was | Warum |
|---|---|
| Zeile `ProxmoxManager <Version>` in `SHA256SUMS` | Steht in der Signatur. Ohne sie nimmt kein installierter Server ein Update an |
| Pakete `proxmoxmanager-linux-amd64.tar.gz` und `proxmoxmanager-helper.tar.gz` | Unter diesem Namen lädt sie das Update |
| Dienste, Ordner und der Nutzer `proxmoxmanager` im Container | Bestehende Container haben sie schon |
| `app: 'proxmoxmanager'` in `/api/v1/info` | Daran erkennt die iPhone-App den Server |
| Alles in `helper/` | Jede Änderung dort verlangt ein Update auf allen Hosts |
| Alte Befehle wie `proxmoxmanager-passwort` | Bleiben neben den neuen mit `undryx-` |

Das Repo hieß bis zum 31. Dezember 2026 `ProxmoxManager`. GitHub leitet von dort weiter, und installierte Server holen ihre Updates über die alte Adresse. **Unter `rickifritti/ProxmoxManager` darf deshalb nie wieder ein Projekt angelegt werden**, sonst endet die Umleitung.

Den Schriftzug zeichnet `app/src/lib/components/Wordmark.svelte`. Die beiden Dateien `docs/bilder/readme/schriftzug-*.svg` sind Kopien davon für die README. Der Slogan steht in `i18n/*/login.ts`.

Noch zu prüfen: eine neue Installation am echten Proxmox. Das geht erst mit der fertigen v1.4.1, weil der Installer keine Betas lädt.

### Englisch (seit v1.1.0)

| Teil | Stand |
|---|---|
| Sprachwahl, Login, Menü, Suche, Übersicht, Einstellungen, Update der App | Fertig |
| Updates und Zeitpläne mit allen Meldungen, Update-Karte beim Dienst | Fertig |
| Backups, Aufgaben, Speicher | Fertig |
| Netzwerk, Host, Rest der Dienst-Seite | Fertig |
| Unterseiten „Benachrichtigungen“ und „Update Agent“, letzte Meldungen beim Update der App | Fertig |
| Eigene Sprache für Push (`language` in den Einstellungen von ntfy) | Fertig |
| Protokolle, Fehlerdetails und Snapshot-Beschreibung des Agents. Er schreibt sie immer auf Deutsch, die App übersetzt sie beim Anzeigen (`agent-text.ts`) | Fertig |
| Meldungen aus dem Container beim Update der App und die Beschreibungen der Releases | Fertig |
| Eintrag für v1.1.0 in `CHANGELOG.md`, auch mit dem neuen Namen Update Agent | Fertig |
| README auf Englisch (`README.md`) mit eigenen Bildern, Deutsch in `README.de.md` | Fertig |
| Neuinstallation mit Sprachwahl | Am echten Proxmox geprüft |
| Befehle im Container und Installer des Update Agents | Fertig, am echten Proxmox noch zu prüfen |
| Update von v1.0.0 per Klick | Am echten Proxmox geprüft |
| Englische Nachricht aufs iPhone | Noch zu prüfen |
| Website mit Demo auf Englisch und Deutsch, mit neuen Bildern | Fertig |
| Neue Bilder der Anleitungen mit dem Namen Update Agent | Fertig |
| Anleitungen in `docs/` auf Englisch | Offen, noch nicht entschieden |

Seit v1.1.0 heißt der Update-Helfer in jeder Sprache **Update Agent**. Im Code und in allem, was auf den Hosts schon eingerichtet ist, bleibt der alte Name: `helper/`, `proxmoxmanager-helper`, `HELPERS`, `HELPER_TOKEN`, `helper.sha256`. Die alte Adresse `/einstellungen/update-helfer` leitet weiter, weil v1.0.0 nach dem Update noch dorthin führt. In `helper/main.go` steht der alte Name noch in einer Logzeile: Jede Änderung dort verlangt ein Update auf allen Hosts, deshalb wartet sie, bis der Agent sowieso ein Update braucht.

**Feste Zeilen des Agents ändern:** Die App erkennt sie an den deutschen Texten in `i18n/de/helper.ts` (`log`, `details`). Ändere immer beide Stellen. `agent-text.test.ts` vergleicht sie mit dem Go-Code. Frühere Fassungen einer Zeile bleiben sonst unübersetzt.

### So aktualisiert sich die App selbst

| Teil | Wo |
|---|---|
| Neue Version suchen, Update anfordern, Stand lesen | `app/src/lib/server/services/self-update.ts` |
| Fenster | `app/src/lib/components/SelfUpdateDialog.svelte` |
| Systemdienst, der auf den Knopf wartet | `deploy/container/proxmoxmanager-update.path` und `.service` |
| Das Update selbst, auch für den Befehl `update` | `deploy/container/update.mjs` |

- **Die App hat keine Rechte dafür.** Sie legt nur die leere Datei `update-request` in ihren Datenordner. Der Systemdienst löscht sie und holt immer das neueste Release. Eine Version oder Adresse kann die App nicht vorgeben.
- **Betas:** Der Schalter ist die leere Datei `beta-channel` im selben Ordner. Gibt es sie, nimmt der Dienst die höchste Version aus der Liste der Releases, sonst das „latest“ von GitHub, und das ist nie eine Beta. Ob etwas eine Beta ist, entscheidet nur der Name. Die Regeln stehen zweimal, in `app/src/lib/version.ts` und `deploy/container/update.mjs`, `deploy.test.ts` vergleicht sie.
- **Stand:** steht in `/run/proxmoxmanager-update/status.json`. Die App darf die Datei nur lesen. Geht etwas schief, steht dort nur, welcher Text es ist, und die App zeigt ihn in der Sprache des Lesers. Die Texte gibt es deshalb zweimal, in `i18n/*/version.ts` (`container`) und in `deploy/container/texts.mjs`. `self-update.test.ts` vergleicht sie.
- **Während des Neustarts** fragt das Fenster weiter unter `/version` nach. Dort antwortet dann schon die neue Version, deshalb muss die Antwort ihre Form behalten.
- **Oranges Ausrufezeichen:** Jedes Release enthält `helper.sha256`. Die App vergleicht damit, welche Version einen neuen Agent mitbringt.
- **Projekt:** Die Datei `REPO` im Paket nennt es.
- **Zurück nach einem Fehlstart:** Stürzt die neue Version ständig ab, verweigert systemd bald jeden weiteren Start, auch den der alten. Deshalb steht vor dem Start `systemctl reset-failed`, und `RestartSec` bleibt bei 5 Sekunden: Das hilft auch, wenn noch ein älterer Updater läuft.

### So ist der Container gehärtet (ab v1.4.1)

| Teil | Wo |
|---|---|
| Dienst der App, eingesperrt durch systemd und Node.js | `deploy/container/proxmoxmanager.service` |
| Dienste für Einrichtung, Paketsuche und Update, alle root | die übrigen `.service` in `deploy/container/` |
| Unnötiges abschalten: neue Container und der Befehl `undryx-aufraeumen` | `deploy/container/tidy.sh` |

- **Liest die App eine neue Datei,** trage sie bei `--allow-fs-read` ein. Fehlt sie dort, geht es in der Demo und nur im Container nicht. `deploy.test.ts` prüft die Pfade aus `services/index.ts` und `env`.
- **Für systemd:** Ein Update bringt die Dienst-Dateien mit, sie gelten also auch in bestehenden Containern. Abschalten darf ein Update dort nichts, dafür ist der Befehl da.
- **Der Dienst für das Update** ist beim Schreiben nicht begrenzt. Er installiert die jeweils nächste Version, und die braucht vielleicht einen neuen Ort.
- **`ProtectProc`** wirkt im unprivilegierten Container nicht. Andere Prozesse verbirgt nur die Schranke von Node.js.
- **`MemoryDenyWriteExecute`** fehlt, weil Node.js damit nicht startet.
- **Testen:** Die Dienst-Dateien lassen sich auf dem Mac nicht prüfen. Für v1.4.1 lief dafür ein unprivilegierter Container mit Debian 13 (LXC, `nesting=1`) in einer VM mit Lima. Immer auch prüfen: Update von der letzten Version, und zurück nach einer Version, die nicht startet.

### So arbeiten die Benachrichtigungen

| Teil | Wo |
|---|---|
| Was gemeldet wird, merken, zusammenfassen, senden | `app/src/lib/server/services/notify.ts` |
| Taktgeber, jede Minute (`watch`) | `app/src/lib/server/services/index.ts` |
| Seite | `app/src/routes/(app)/einstellungen/benachrichtigungen/` |

- **Grundlage ist die Startseite.** Backups zählen aber einzeln, damit ein zweiter Fehler nicht untergeht.
- **Gemerkt wird in der Datenbank** (`notify_state`). Ein Neustart der App meldet nichts doppelt.
- **Unklar heißt nicht behoben:** Ist ein Host weg oder etwas nicht lesbar, bleibt ein gemeldetes Problem offen.
- **IPv4-Adressen** werden aus jedem Text entfernt. Die Adresse der App geht nur auf Wunsch mit.
- **Eigener Takt:** Ein langsamer ntfy-Server hält keine Updates auf. Sind die Nachrichten aus, fragt im Hintergrund niemand Proxmox.
- **Ausgenutzte Lücken (ab v1.4.1):** Die Art `exploited` ist die Zustimmung, dass die App von selbst bei OSV.dev, GitHub und CISA nachsieht. Einschalten geht deshalb nur mit der Profi-Ansicht (`needsExpert`), die sonst nur ein Cookie im Browser ist. Die iPhone-App merkt sie sich auf dem Gerät und schickt sie als `?expert=1` mit (`isExpert` in `server/api.ts`). Nur dann liefern `/api/v1/updates` und `/api/v1/services/…` auch die Lücken (`security`). Gemerkt wird pro Dienst und CVE. Solange etwas unklar ist, gilt die Lücke nie als behoben. In `/api/v1/notifications` steht dafür `locked`.
- **Push auf dem iPhone** ist bei ntfy nicht immer zuverlässig. Bleibt das so, wäre Web-Push direkt aus der App die Alternative. Ob das iPhone das mit der eigenen CA erlaubt, ist ungeprüft.
- **Push in der iPhone-App:** `services/phones.ts` schickt über den [Vermittlungsdienst](#vermittlungsdienst-für-die-iphone-app), mit einem eigenen Schlüssel direkt an Apple. Dieser Schlüssel gehört dem Entwicklerkonto der App und darf nie ins Repo. Scheitert nur einer der beiden Wege, wird nicht wiederholt, sonst klingelt das andere Handy doppelt.

### Vermittlungsdienst für die iPhone-App

Er läuft unter `push.undryx.com`. Sein Code liegt in einem eigenen Projekt, `undryx-push`.

Apple nimmt Nachrichten nur mit dem Schlüssel aus dem Entwicklerkonto der App an. Den darf man nicht an alle Nutzer verteilen: Wer ihn hat, kann Nachrichten an alle iPhones mit der App schicken. Deshalb liegt er an genau einer Stelle, im Vermittlungsdienst:

Undryx Server → Vermittlungsdienst → Apple → iPhone

**Ablauf**

1. Beim Einschalten erzeugt die App einen zufälligen Schlüssel mit 32 Bytes. Sie schickt ihn als `key` (Base64) mit ihrer Adresse bei Apple an `/api/v1/notifications/phone`.
2. Bei einem Problem verschlüsselt Undryx Server die Nachricht damit und schickt sie an den Dienst.
3. Der Dienst reicht sie an Apple weiter, die App entschlüsselt sie. Weder der Dienst noch Apple können sie lesen.

**Was der Dienst annimmt:** `POST /v1/messages` mit JSON

| Feld | Inhalt |
|---|---|
| `token` | Adresse des iPhones bei Apple, 64 bis 200 Zeichen, hexadezimal |
| `urgent` | `true`: klingelt. `false`: erscheint nur in der Mitteilungszentrale |
| `message` | Base64 aus Nonce (12 Bytes), Inhalt und Prüfsumme (16 Bytes), AES-256-GCM. Höchstens 3600 Zeichen. Der Inhalt ist JSON mit `title`, `text` und `path` |

**Was er antwortet**

| Status | Bedeutung | Was Undryx Server macht |
|---|---|---|
| 200 | Apple hat die Nachricht angenommen | nichts weiter |
| 410 | Apple meldet `Unregistered` oder auf beiden Servern `BadDeviceToken` | entfernt das iPhone |
| 422 | Die Adresse gehört zu einer anderen App (`DeviceTokenNotForTopic`), oder die App kommt direkt aus Xcode und der Schlüssel gilt nur für „Production“ | weist auf den eigenen Schlüssel hin |
| 429 | zu viele Nachrichten in dieser Stunde | zeigt es an |
| andere | Problem mit dem Dienst oder mit Apple | zeigt es an |

**Worauf es dabei ankommt**

- **Schlüssel:** nur in einer geschützten Datei auf dem Server, nie im Repo.
- **Nichts speichern:** Die Adresse kommt mit jeder Nachricht mit. Eine Datenbank ist nicht nötig, und Adressen gehören auch nicht ins Log.
- **Missbrauch:** Er nimmt Nachrichten von jedem an, denn die Server haben kein Konto. Deshalb ist die Anzahl pro iPhone und pro IP begrenzt, vor allem bei ungültigen Adressen.
- **Kein fremder Text:** An Apple geht ein fester Text wie „In der App gibt es etwas Neues“, dazu `mutable-content` und die verschlüsselte Nachricht. So kann niemand über den Dienst eigene Texte verschicken.
- **Verbindung zu Apple:** offen halten. Viele kurze Verbindungen wertet Apple als Angriff.
- **App:** Eine Notification Service Extension ersetzt den festen Text durch die entschlüsselte Nachricht. App und Extension teilen sich den Schlüssel über den Schlüsselbund, lesbar auch bei gesperrtem iPhone.

**Adresse:** `RELAY` in `src/lib/server/config.ts`. Zum Testen geht eine andere mit `PUSH_RELAY=https://…` in der Umgebung. Ein eigener Schlüssel von Apple geht immer vor.

### So arbeitet die Seite „Update Agent“

| Teil | Wo |
|---|---|
| Befehle und Prüfung der Eingaben | `app/src/lib/helper-commands.ts` |
| Hosts, Adressen und Stand der Agents (`loadHelpers`) | `app/src/lib/server/services/index.ts` |
| Seite | `app/src/routes/(app)/einstellungen/update-agent/` |

- **Hosts** kommen aus dem Proxmox-Cluster, ihre Adresse aus `HELPERS`, sonst aus den Netzwerkeinstellungen des Hosts.
- **Veraltet?** Der Agent nennt in `/v1/info` die Prüfsumme seines Programms (`build`). Die App vergleicht sie mit `helper.sha256` aus ihrem Release. Nennt er keine, ist er älter als dieser Vergleich.
- **Token beim Neuinstallieren:** Ist ein Agent nicht erreichbar oder lehnt er die App ab, holt der Befehl den Token von einem Host, dessen Agent läuft. Gibt es keinen, fragt er danach.
- **Nur geprüfte Werte** kommen in einen Befehl. Der Token steht nie auf der Seite.

### So erkennt die App neue Versionen (neu in v1.4.2)

Der Agent meldet, was installiert ist. Die App liest im Community-Skript, woher das Update käme, fragt dort nach der neuesten Version und vergleicht.

| Teil | Wo |
|---|---|
| Installierte Version, System und Pakete aus dem Container lesen | `inspectScript` und `appPackages` in `helper/scripts.go` |
| Community-Skript auswerten | `app/src/lib/server/services/script-source.ts` |
| Apps mit anderer Quelle oder anderem Paketnamen | `app/src/lib/server/services/known-scripts.ts` |
| Versionen vergleichen | `app/src/lib/server/services/script-versions.ts` |
| Neueste Version abfragen und merken | `app/src/lib/server/services/releases.ts` |
| Hinweise vor einem Update | `app/src/lib/server/services/script-cautions.ts`, Texte unter `cautions` in `app/src/lib/i18n/<Sprache>/updates.ts`, Anzeige in `Caution.svelte` |
| Abschnitt „Ohne Update-Befehl“ | `app/src/routes/(app)/updates/` |

- **Reihenfolge:** Zuerst zählt `otherSources`, dann die Quelle aus dem Skript, zuletzt das Paket im Container. Bei Paketen kommt die neue Version aus den Paketlisten, die der Agent für die OS-Updates liest.
- **Lieber unbekannt als falsch:** Viele Skripte fragen auch nach einer Datenbank oder einem Hilfsprogramm. Was zur App gehört, erkennt `parseScript` am Namen. Lässt sich eine Angabe nicht lesen, bleibt die Version unbekannt.
- **Feste Adressen:** Das Skript nennt nur Projekte auf GitHub, GitLab und Codeberg. Alle anderen Adressen stehen fest in `known-scripts.ts`. Ein Skript kann die App nicht auf eine andere Adresse lenken.
- **Gemerkt** wird ein Skript 24 Stunden und eine Version 6 Stunden. Nach einem Fehler fragt die App frühestens nach 15 Minuten wieder. Lehnt die Schnittstelle von GitHub ab, hilft bei Releases die Website von GitHub aus.
- **Ohne Update-Befehl (`byHand`):** Das Skript sagt selbst, dass es die App nicht aktualisiert. Die App bietet dann kein Update an, und `checkTarget` in `updates.ts` lehnt es auch über die API ab. AdGuard Home, Frigate und WordPress stehen zusätzlich in `ownUpdaters`, damit ihre neueste Version trotzdem erscheint.
- **Hinweise (`caution`)** ändern nichts an der Auswahl, auch nicht bei Zeitplänen. Ist die Version unbekannt, erscheint der Hinweis vorsichtshalber. Steht im Skript `exit 75` und gibt es keinen eigenen Eintrag, kommt ein allgemeiner Hinweis.
- **Unterbrochenes Update:** Die Skripte legen die alte Version so lange als `<app>.pending` ab. Gibt es diese Datei, gilt sie.
- **Alter Agent:** Er meldet weder das System noch die Pakete der Apps. Ein wartendes Update erkennt die App über die OS-Updates trotzdem, „aktuell“ zeigt sie bei diesen Apps erst nach einem Update des Agents.

So kommt eine App dazu, die „unbekannt“ bleibt:

1. Im Community-Skript unter `ct/` nachsehen, woher `update_script` die Version nimmt.
2. Andere Quelle: in `otherSources` eintragen. Anderer Paketname: in `packages` **und** in `appPackages` eintragen, ein Test vergleicht beide Listen. Die Version liegt an einem anderen Ort im Container: in `inspectScript` ergänzen. Die letzten beiden brauchen ein Update des Agents.
3. Mit einer echten Antwort der Quelle prüfen, ob die Version stimmt, und einen Test in `app/tests/unit/releases.test.ts` ergänzen.

Die Community Scripts ändern sich laufend. Die Hinweise sind auf dem Stand vom 01.01.2027 und gehören vor jeder größeren Version noch einmal geprüft.

**Geprüft** sind alle 831 Skripte für Container in einer Simulation: 748 mit Vergleich, 24 ohne Update-Befehl, 20 reine Systeme, 39 unbekannt. **Am echten Proxmox noch offen** (Stand 01.01.2027, v1.4.2-beta.1).

### So arbeiten die OS-Updates

| Teil | Wo |
|---|---|
| Paketlisten prüfen, Update, Neustart | `helper/system.go` |
| Auftrag `update` mit `kind: "os"` | `helper/jobs.go`, `helper/api.go` |
| Abfrage beim Agent (`/v1/systems`) | `app/src/lib/server/services/updates.ts` |
| Reiter „OS“ | `app/src/routes/(app)/updates/` |
| Profi-Ansicht: Lücken nachschlagen | `app/src/lib/server/services/vulnerabilities.ts`, Score in `cvss.ts` |

- **Gleicher Weg wie App-Updates:** Sicherung, Warteschlange, Zeitpläne und Zurückrollen sind dieselben, nur der Schritt „Update“ ist ein anderer.
- **Alter Agent:** Er lehnt das Feld `kind` ab. So wird aus einem OS-Update nie ein App-Update.
- **Aktuell nur bei voller Antwort:** Fehlt eine Paketquelle, ist der Stand unbekannt.
- **Fehlende Paketquelle:** Der Agent meldet nur `sources_failed`. Welche Quelle es ist und ob sie Zustimmung braucht, liest die App aus seinem Protokoll (`helper/package-sources.ts`). Das Protokoll kommt aus dem Container: Übernommen wird nur der Name des Hosts, der Befehl besteht aus festen Teilen. Der Lauf gilt als erledigt, mit Hinweis.
- **Neustart** nur, wenn das System ihn verlangt oder laufende Programme noch ersetzte Bibliotheken nutzen.
- **Profi-Ansicht:** Geschlossen ist, was OSV.dev für die alte Version nennt und für die neue nicht mehr. OSV kennt nur Quellpakete, deshalb liefert der Agent sie mit (`list` in `/v1/systems`). Fehlt etwas, heißt es „unbekannt“, nie „keine Lücke“. Bekannte Programme aus anderen Quellen stehen in `programs.ts` und werden mit der Version des Programms unter `Bitnami` oder `Go` gesucht. Bei `Go` steht eine Lücke oft unter mehreren Nummern, deshalb zählt die CVE. OSV antwortet bei unbekannten Namen wie bei „keine Lücke“, deshalb hat jedes eine alte Version zur Gegenprobe. Vor einem neuen Eintrag mit echten Versionen prüfen, ob der Vergleich stimmt. Die Lücken der Apps kommen aus den Sicherheitsmeldungen ihres Projekts auf GitHub (`advisories.ts`). Die Versionen darin sind von Hand geschrieben. Was sich nicht sicher lesen lässt, zählt als „unklar“.
- **Proxmox-Hosts:** `helper/hostsystem.go` (`/v1/host`), Anzeige in `HostUpdates.svelte`. Der Agent ruft dafür `apt-get update`, `apt-get -s dist-upgrade`, `apt-cache` und `dpkg-query` auf, ohne Shell. Einen Auftrag zum Installieren gibt es absichtlich nicht.
- **Backup-Dateien:** `helper/backupfiles.go` (`/v1/backups`) liest `pvesm list` und nennt nur VMID und Beginn. Der Abgleich mit den Protokollen steht in `services/backups.ts` (`existing`). Als gelöscht gilt eine Datei nur, wenn der Host, der sie angelegt hat, danach alle seine Speicher vollständig gelesen hat. Die Liste gilt eine halbe Stunde, damit Platten nicht ständig anlaufen.
- **„Neustart offen“** heißt: In `/boot` liegt ein neuerer Proxmox-Kernel als der laufende. Ist einer mit `proxmox-boot-tool` festgelegt, bleibt es still.
- **Ein echtes `apt`** prüft nur der Test auf GitHub (`TestCheckOnARealSystem`), auf dem Mac läuft er nicht.

### So arbeitet der Sicherheitsbericht

Seite `/bericht`, verlinkt nur in den Einstellungen und in der Suche. Die Logik steht in `app/src/lib/report.ts`, ohne Zugriff auf Server oder Browser.

- **„In Ordnung“ nur, wenn die App es weiß.** Antwortet ein System nicht, läuft die Prüfung noch oder war GitHub mehr als drei Tage nicht erreichbar, heißt es „Unbekannt“. Was fehlt, steht im Abschnitt „Was dieser Bericht nicht weiß“. Ein neuer Bereich braucht beides.
- **Lücken** kommen aus der Profi-Ansicht. Ist sie aus, fragt auch der Bericht niemanden.
- **Keine Adressen:** Der Bericht wird weitergegeben, deshalb steht darin keine IP. Die Diensteliste der App enthält sie, sie also nie in `ReportInput` oder auf der Seite ausgeben. Ein Browser-Test prüft das.
- **Das PDF macht der Browser** über das Druckfenster, dafür gibt es keine Bibliothek. Regeln für den Druck stehen in `app.css` und als `print:` an den Elementen.
- **Wortwahl:** Der Bericht ist eine Momentaufnahme und keine unabhängige Prüfung. Er bescheinigt keine Norm.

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
| Seite „Zeitpläne“ | `app/src/routes/(app)/zeitplaene/` |
| Dasselbe für die iPhone-App | `app/src/routes/api/v1/schedules/` |
| Verlauf: Zeitraum und Platz auf der Achse | `app/src/lib/schedule-axis.ts` |
| Verlauf: Anzeige | `app/src/lib/components/ScheduleHistory.svelte` |
| Leuchtende Zeichen und Linie, auch für die Backups | `app/src/lib/timeline.ts`, `app/src/lib/components/Timeline*.svelte` |
| Verlauf: erfundene Läufe für die Demo | `app/src/lib/server/services/schedules-demo.ts` |

- **Die Updates laufen über das Bulk-Update.** Ein Zeitplan füllt nur dessen Warteschlange.
- **Automatisch zurückrollen** macht der Agent im selben Auftrag (`undo` in `helper/jobs.go`), damit ein Neustart der App nichts ändert. Er tut es nur, wenn der Dienst vorher lief, die Adresse dem Container gehört und dort sicher nichts antwortet. Übersprungene Versionen stehen in `skipped_versions`.
- **Uhrzeit:** Jeder Zeitplan speichert die Zeitzone des Browsers, in dem er zuletzt gespeichert wurde. Die Uhr des Containers spielt keine Rolle.
- **Sicherung:** Steht im Zeitplan (`backup`). Ohne Sicherung läuft er nur, wenn dort oder beim Container „Nichts“ gewählt ist. Bei „Wie beim Dienst“ gilt die Einstellung des Containers, auch „Nichts“. Bei Bind-Mounts wird aus jedem Snapshot ein Backup.
- **Warten:** Laufen andere Updates oder ein Backup auf demselben Host, versucht die App es jede Minute neu. Nach 2 Stunden fällt der Termin aus und steht auf der Startseite.
- **Verlauf:** Jeder beendete Lauf steht in `schedule_runs`, mit seinen Containern als JSON. Nach 400 Tagen wird er gelöscht. `bulk_runs` kennt dagegen nur den letzten Lauf.
- **Kein Nachholen:** War die App zur geplanten Zeit länger als 10 Minuten aus, fällt der Termin aus.

### So arbeitet das Bulk-Update

| Teil | Wo |
|---|---|
| Warteschlange, ein Container nach dem anderen im ganzen Cluster | `app/src/lib/server/services/bulk.ts` |
| Auswahl der Snapshots, die weg können | `app/src/lib/server/services/cleanup.ts` |
| Taktgeber für beides, Prüfung vor dem Start | `app/src/lib/server/services/index.ts` |
| Seite „Updates“ | `app/src/routes/(app)/updates/`, `app/src/lib/components/BulkRunCard.svelte` |
| Löschen im Agent, Auftragstyp `cleanup` | `helper/jobs.go` |

- **Die Warteschlange liegt in der Datenbank der App.** Startet die App neu, läuft das aktuelle Update im Agent weiter, danach geht es mit dem nächsten Container weiter.
- **Nichts startet doppelt:** Jeder Auftrag hat eine Kennung (`ref`). Kommt sie zweimal an, liefert der Agent den ersten Auftrag zurück.
- **Unklarer Stand hält alles an:** Antwortet der Agent während eines Updates nicht, startet nichts Neues, bis er wieder da ist oder der Nutzer abbricht.
- **„Übersprungen“ heißt:** Das Update hat nicht begonnen, am Container hat sich nichts geändert.
- **Aufgeräumt wird nur, wenn kein Lauf aktiv ist.** Der Agent vergisst keinen Auftrag, dessen Snapshot noch existiert.

### So arbeitet die Backup-Ampel

| Teil | Wo |
|---|---|
| Protokolle lesen und bewerten | `app/src/lib/server/services/backups.ts` |
| Prognose für den Speicher | `app/src/lib/server/services/forecast.ts` |
| Texte und Gründe | `app/src/lib/backups.ts` |
| Seite „Backups“ | `app/src/routes/(app)/backups/` |
| Ring, Zeitstrahl und Striche | `app/src/lib/components/ServiceRing.svelte`, `BackupTimeline.svelte`, `BackupDays.svelte` |

- **Quelle sind die Protokolle von `vzdump`**, nicht die Backup-Dateien. Dafür reicht `Sys.Audit`.
- **Jedes Protokoll wird einmal gelesen**, das Ergebnis bleibt 400 Tage in der Datenbank. Der erste Blick reicht 90 Tage zurück.
- **Ungelesen heißt „unbekannt“**, nicht „kein Backup“.
- **Der letzte Versuch eines Tages zählt**, im Zeitstrahl wie in den Strichen. Die Tage richten sich nach der Zeitzone des Browsers.
- **Wird ein Dienst neu angelegt**, zählen ältere Backups mit derselben VMID nicht.
- **Ein neuer Dienst ohne Backup** gilt 24 Stunden lang als „Neu angelegt“ und wird nicht gemeldet (`newUntil`). Den Zeitpunkt liefern die Aufgaben `vzcreate` und `qmcreate`. Bei Klonen nennt Proxmox dort die VMID der Vorlage, deshalb zählen sie nicht.
- **Die Prognose** nimmt den Median des Wachstums der letzten 30 Tage, damit ein einzelner Sprung wenig ausmacht.

### So arbeitet die Seite „Aufgaben“

| Teil | Wo |
|---|---|
| Namen, Gründe, Backups zusammenfassen | `app/src/lib/tasks.ts` |
| Ergebnis pro Dienst (`results`) | `app/src/lib/server/services/backups.ts` |
| Zeile und Protokoll, auch auf der Seite eines Dienstes | `app/src/lib/components/TaskRow.svelte`, `TaskLog.svelte` |
| Seite | `app/src/routes/(app)/aufgaben/` |

- **Quelle ist `/cluster/tasks`.** Proxmox liefert dort nur die neuesten Aufgaben.
- **Zusammengefasst** werden Backup-Aufträge verschiedener Hosts, die höchstens 5 Minuten auseinander beginnen.
- **Unbekannte Meldungen** bleiben, wie Proxmox sie schreibt.
- **Kein Fortschritt in Prozent:** Proxmox nennt ihn nur bei VMs, nicht bei Containern. Deshalb bewusst weggelassen.

### Neuer Chat

Zum Beispiel so beginnen: „Lies docs/entwicklung.md und sag mir, was als Nächstes ansteht.“
