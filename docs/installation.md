# Installation im Detail

Die kurze Fassung steht in der [README](../README.de.md#einrichten). Hier findest du alle Einzelheiten.

Die App läuft in einem eigenen kleinen Container (Debian 13, 1 Kern, 1 GB RAM, 8 GB Platte). Ein Befehl legt ihn fertig eingerichtet an und lässt ihn **ausgeschaltet**, damit du zuerst Netzwerk und VLAN einstellen kannst.

Mit einem Host brauchst du nur die Schritte 1 bis 3. Schritt 4 ist optional, [Schritt 5](#5-optional-weitere-hosts-im-cluster) ist nur für einen Cluster mit mehreren Hosts.

## 1. Host: Container anlegen

In Proxmox den **Host** anklicken, „Shell“ öffnen und als root ausführen. Im Cluster kannst du einen beliebigen Host nehmen:

```sh
bash -c "$(curl -fsSL https://github.com/rickifritti/ProxmoxManager/releases/latest/download/install.sh)" -- https://github.com/rickifritti/ProxmoxManager
```

Das Skript fragt nach der Sprache, nach der VMID (Enter nimmt die nächste freie im Cluster) und zweimal nach einem Root-Passwort für den Container. Den Speicher wählt es selbst. Vorgeben kannst du die Werte mit `--lang de`, `--vmid 150`, `--storage local-lvm` oder `--bridge vmbr1` am Ende.

| Was es anlegt | Einzelheiten |
|---|---|
| Container `undryx-server` | Unprivilegiert, startet später mit dem Host, bleibt jetzt aus |
| Rolle `UndryxServer` und Nutzer `undryx-server@pve` | `VM.Audit`, `Sys.Audit`, `Datastore.Audit`, `VM.PowerMgmt`: lesen und Dienste schalten, sonst nichts |
| API-Token `app-<VMID>` | Liegt nur im Container, für root lesbar |

<a id="alte-namen"></a>**Mit v1.4.0 oder früher installiert?** Dann heißen bei dir der Container `proxmoxmanager`, die Rolle `ProxmoxManager`, der Nutzer `proxmoxmanager@pve` und das Zertifikat „ProxmoxManager CA“. Das bleibt so und funktioniert weiter. Setze in den Befehlen für Proxmox auf dieser Seite deine Namen ein. Die Befehle in der Konsole des Containers fingen bis v1.4.0 mit `proxmoxmanager-` an statt mit `undryx-`. Nach dem Update funktioniert beides.

Am Ende stehen Name und Passwort für den ersten Login in der App. **Das Passwort wird nur dort angezeigt.** Schlägt die Installation fehl, entfernt das Skript den angefangenen Container und seinen Token wieder.

## 2. Netzwerk einstellen und starten

In Proxmox den neuen **Container** `undryx-server` anklicken, dann „Netzwerk“ > `net0` > „Bearbeiten“:

| Feld | Automatische IP | Feste IP (empfohlen) |
|---|---|---|
| Bridge | `vmbr0` (voreingestellt) | `vmbr0` (voreingestellt) |
| VLAN-Tag | leer oder deine VLAN-Nummer | leer oder deine VLAN-Nummer |
| IPv4 | DHCP (voreingestellt) | Statisch, z. B. `192.168.1.50/24` |
| Gateway | leer | IP deines Routers, z. B. `192.168.1.1` |

Trage hier die IP ein, unter der du **Undryx Server** öffnen willst, nicht die des Hosts. Sie muss im Netz noch frei sein.

Dann den Container **starten**.

Der Container muss die Proxmox-Hosts auf Port 8006 erreichen, für den Update Agent auch auf Port 8010. Liegt er in einem anderen VLAN, muss die Firewall dazwischen das erlauben. Zum ersten Start braucht er kein Internet, später für `update` und den Versionsvergleich schon.

Die Konsole in Proxmox fragt nach Name (`root`) und dem Passwort aus Schritt 1. SSH ist standardmäßig aus. Einschalten: `systemctl enable --now ssh`, ausschalten: `systemctl disable --now ssh.service ssh.socket`. Die Anmeldung ist darüber nur mit einem Schlüssel möglich. Passwort vergessen: auf dem Host `pct exec <VMID> -- passwd` ausführen.

**Container, die mit v0.0.5 oder früher angelegt wurden,** öffnen die Konsole weiter ohne Passwort. So stellst du sie um, in der Konsole des Containers:

```sh
passwd && rm /etc/systemd/system/container-getty@1.service.d/override.conf && systemctl daemon-reload
```

Der erste Teil setzt das Passwort, der Rest schaltet die automatische Anmeldung ab dem nächsten Abmelden ab.

## 3. Anmelden

Nach etwa einer Minute im Browser öffnen, im Beispiel `https://192.168.1.50`:

```
https://<IP des Containers>
```

<img src="bilder/anleitungen/de/anmelden.webp" width="640" alt="Anmeldeseite mit dem Schriftzug Undryx Server und den Feldern für Name und Passwort">

Die IP steht auch in der Konsole des Containers, sobald du dich dort anmeldest. Der Name ist `admin`, das Passwort steht in der Ausgabe von Schritt 1. Die Warnung vor dem Zertifikat ist normal, du kannst sie bestätigen.

**Mit nur einem Host bist du jetzt fertig.** Willst du Container aus der App heraus aktualisieren oder ihre Logs sehen, richte noch den [Update Agent](update-agent.md) ein.

## 4. Optional: Geräte einrichten

Auf deinen Geräten wird kein Programm installiert. Der Container erstellt beim ersten Start sein eigenes Zertifikat. Bis ein Gerät es kennt, warnt der Browser.

In der App unter „Einstellungen“ > „Warnung im Browser beheben“ auf „Zertifikat laden“ tippen, dann:

- **Mac:** Datei doppelklicken, in der Schlüsselbundverwaltung „Undryx Server CA“ öffnen und unter „Vertrauen“ auf „Immer vertrauen“ stellen.
- **Windows:** Datei doppelklicken und „Zertifikat installieren“ wählen. Im Assistenten „Alle Zertifikate in folgendem Speicher speichern“ > „Durchsuchen“ > „Vertrauenswürdige Stammzertifizierungsstellen“. Danach den Browser neu öffnen.
- **iPhone:** In Safari laden und das Profil in den Einstellungen installieren. Danach unter Allgemein > Info > Zertifikatsvertrauenseinstellungen einschalten.
- **Android:** Laden, dann in den Einstellungen nach „CA-Zertifikat“ suchen, „Trotzdem installieren“ wählen und die Datei öffnen. Beim Pixel liegt es unter „Sicherheit & Datenschutz“ > „Weitere Sicherheitseinstellungen“ > „Verschlüsselung & Anmeldedaten“ > „Ein Zertifikat installieren“, andere Hersteller nennen es anders.

Danach kannst du Undryx Server [wie eine App auf den Startbildschirm legen](../README.de.md#auf-dem-handy).

Die CA gilt nur für private IP-Adressen, nie für Seiten im Internet. Ihr Schlüssel bleibt im Container. Ändert sich die IP, erstellt der Container beim nächsten Start ein neues Zertifikat, die Geräte musst du nicht neu einrichten. Vor dem Ablauf erneuert er es selbst.

## 5. Optional: Weitere Hosts im Cluster

Die App installierst du **nicht** noch einmal. Welche Schritte nötig sind, hängt davon ab, seit wann der Host im Cluster ist.

### 5.1 Der Host war bei der Installation schon im Cluster

Dann ist nichts zu tun. Das Skript hat die Adressen aller Hosts eingetragen, und die App zeigt sie alle an.

### 5.2 Der Host kam erst später in den Cluster

Die App zeigt ihn automatisch an. Trage trotzdem seine Adresse ein, damit die App auch ihn fragen kann, wenn ein anderer Host ausfällt. In der Konsole des **Containers** `undryx-server`:

```sh
nano /etc/proxmoxmanager/env
```

In der Zeile `PVE_URLS` die IP **des neuen Hosts** hinten anhängen, mit Komma und ohne Leerzeichen. Im Beispiel kommt Host 3 mit der IP `192.168.1.13` dazu:

```sh
PVE_URLS=https://192.168.1.11:8006,https://192.168.1.12:8006,https://192.168.1.13:8006
```

Speichern mit Strg+O und Enter, schließen mit Strg+X. Dann:

```sh
systemctl restart proxmoxmanager
```

### 5.3 Container auf diesen Hosts aktualisieren

Dafür braucht jeder Host den Update Agent, siehe [In der App einrichten](update-agent.md#in-der-app-einrichten).

**Hosts ohne gemeinsamen Cluster** kann eine App nicht zusammen verwalten. Installiere sie dort auf jedem Host einzeln.

## App aktualisieren

Die App fragt einmal am Tag bei GitHub nach einer neuen Version. Ist eine verfügbar, zeigt die Startseite sie an:

1. „Update durchführen“ zeigt, was neu ist.
2. „Jetzt aktualisieren“ startet es. Lass das Fenster geöffnet, die App ist zwischendurch kurz nicht erreichbar.

Ein oranges Ausrufezeichen heißt: Danach musst du auch den Update Agent auf jedem Host aktualisieren. Den Befehl zeigt dir die App am Ende.

„Später“ blendet die Meldung bis zur nächsten Version aus. Unter „Einstellungen“ ganz unten findest du das Update trotzdem, und mit „Jetzt prüfen“ sucht die App sofort danach. Auf Wunsch kommt auch ein [Push](benachrichtigungen.md). Laufen gerade Updates von Containern, startet es erst danach.

**In der Konsole des Containers** ist das Update ebenfalls möglich. Bis v0.6.3 ist das der einzige Weg:

```sh
update
```

Beides lädt das neueste Release von GitHub, prüft Signatur und Prüfsumme, sichert die Datenbank und startet neu. Startet die neue Version nicht, wird die alte samt Datenbank wiederhergestellt. Laufende Container-Updates sind davon nicht betroffen. Ist danach ein Update Agent veraltet, steht es auf der Startseite, siehe [In der App einrichten](update-agent.md#in-der-app-einrichten). Debian selbst aktualisierst du [von Hand](updates.md#container-von-proxmoxmanager). Ausstehende Pakete stehen unter „Updates“ > „OS“.

### Container aufräumen

Debian startet im Container Dienste, die die App nicht benötigt, zum Beispiel einen Mailserver. Ab v1.4.1 ist das bei neuen Containern von Anfang an abgeschaltet. Bei einem älteren Container machst du es selbst, in seiner Konsole:

```sh
undryx-aufraeumen
```

Der Befehl zeigt zuerst die geplanten Änderungen und fragt dann nach:

- Mailserver, Cron und Aufgaben ohne Nutzen abschalten
- Pakete von Debian über `https` holen
- im Netzwerk nichts für andere weiterleiten und Umleitungen ablehnen. Läuft im Container zum Beispiel ein VPN, das andere Geräte verbindet, stelle danach das Weiterleiten wieder ein: `net.ipv4.ip_forward = 1` in `/etc/sysctl.d/90-proxmoxmanager.conf`
- Log auf 200 MB begrenzen
- die Konsole nach 15 Minuten ohne Eingabe abmelden. Stört dich das, leere die Datei `/etc/profile.d/proxmoxmanager-timeout.sh`

Hast du eigene Aufgaben für Cron angelegt oder den Mailserver selbst eingerichtet, bleibt beides an. SSH schaltet er nie ab, er weist nur darauf hin. Am Ende steht der Befehl, mit dem du alles wieder einschaltest.

### Beta-Versionen testen

Unter „Einstellungen“ ganz unten schaltest du „Beta-Versionen erhalten“ ein. Neue Versionen wie `1.4.0-beta.1` stehen dann genauso auf der Startseite wie andere, und auch `update` in der Konsole installiert sie. Installiert wird nur, was du selbst startest.

- **Keine Rückkehr per Klick:** Schaltest du die Betas wieder aus, bleibt die installierte Beta, bis eine neuere normale Version erscheint.
- **Zweiter Container:** Installiere Undryx Server zum Testen am besten [noch einmal](#1-host-container-anlegen) mit eigener Nummer und eigener IP, und schalte die Betas nur dort ein. Er hat eine eigene Datenbank, eine eigene Anmeldung und einen eigenen API-Key.
- **Derselbe Cluster:** Auch der zweite Container schaltet echte Dienste. Was du dort stoppst, ist aus.
- **Update Agent:** Der Agent auf einem Host gehört immer zu genau einer App. Führst du den Befehl aus dem zweiten Container auf einem Host aus, kann die erste App dort keine Container mehr aktualisieren.

## Passwörter und Log

In der App unter „Konto“, dem Personen-Symbol oben rechts:

<img src="bilder/anleitungen/de/konto.webp" width="640" alt="Seite Konto mit Passwort, Zwei-Faktor-Anmeldung und angemeldeten Geräten">

- **Passwort ändern:** Alle anderen Geräte werden dabei abgemeldet.
- **Zwei-Faktor-Anmeldung:** Nach dem Passwort fragt die App noch nach einem Code vom Smartphone. Geeignet ist jede Authenticator-App, zum Beispiel Apple Passwörter, Google Authenticator, Aegis oder 2FAS. Beim Einrichten bekommst du 10 Wiederherstellungscodes. Speichere sie nicht auf dem Smartphone, denn du brauchst sie, wenn du keinen Zugriff darauf hast.
- **Angemeldete Geräte:** Du siehst, wo du angemeldet bist, und kannst einzelne oder alle anderen Geräte abmelden.
- **Automatisch abgemeldet** wird ein Gerät nach 7 Tagen, in denen du die App dort nicht benutzt, spätestens aber nach 30 Tagen. Eine offene Seite, die sich nur automatisch aktualisiert, zählt nicht als Nutzung. Updates, Zeitpläne und Nachrichten auf das Smartphone laufen auch ohne Anmeldung weiter.

Alles in der Konsole des Containers, angemeldet als `root`:

| Was | Befehl |
|---|---|
| Passwort für die Anmeldung im Browser vergessen oder kein Zugriff auf das Smartphone für den zweiten Faktor, der Name ist `admin` | `undryx-passwort` |
| Root-Passwort ändern | `passwd` |
| Sprache dieser Befehle ändern, `de` oder `en` | `echo en > /etc/proxmoxmanager/language` |
| Einstellungen ändern | `nano /etc/proxmoxmanager/env`, danach `systemctl restart proxmoxmanager` |
| Log ansehen | `journalctl -u proxmoxmanager -n 50` |
| Anmeldungen und Sperren ansehen | `journalctl -u proxmoxmanager \| grep -E 'Login\|Locked'` |

Ein neues Passwort für den Browser braucht mindestens 12 Zeichen. Sehr häufige Passwörter werden abgelehnt. Nach 5 falschen Anmeldungen ist die Adresse 15 Minuten gesperrt.

Ist die Zwei-Faktor-Anmeldung an, fragt `undryx-passwort` am Ende, ob sie ausgeschaltet werden soll.

## API-Key

Es gibt zwei Schlüssel. Beide stehen im Container in `/etc/proxmoxmanager/env`.

| Schlüssel | Wofür | Woher |
|---|---|---|
| `PVE_TOKEN_ID` und `PVE_TOKEN_SECRET` | Proxmox-API: lesen, starten und stoppen | legt die Installation an, gelangt nie in den Browser |
| `HELPER_TOKENS` | [Update Agent](update-agent.md) | von jedem Host sein eigener, zum Beispiel `pve-1=…,pve-2=…`. Eintragen mit `undryx-agent` |

**Den API-Key erneuern**, zum Beispiel wenn er bekannt geworden ist. Auf einem Proxmox-Host, hier für die VMID `150` ([ältere Installationen](#alte-namen) haben andere Namen):

```sh
pveum user token remove undryx-server@pve app-150
pveum user token add undryx-server@pve app-150 --privsep 1
pveum acl modify / --tokens 'undryx-server@pve!app-150' --roles UndryxServer
```

Der zweite Befehl zeigt unter `value` den neuen Schlüssel. Trage ihn im Container in `/etc/proxmoxmanager/env` bei `PVE_TOKEN_SECRET` ein, dann `systemctl restart proxmoxmanager`.

## Einstellungen von Hand

Sie stehen im Container in `/etc/proxmoxmanager/env`. Nach einer Änderung `systemctl restart proxmoxmanager`.

**Neuer Host im Cluster:** siehe [Schritt 5](#5-optional-weitere-hosts-im-cluster).

**Nur lesen, nichts schalten**, auf einem Proxmox-Host:

```sh
pveum role modify UndryxServer --privs "VM.Audit Sys.Audit Datastore.Audit"
```

**Bridges auf der Seite eines Hosts anzeigen** braucht zusätzlich das Leserecht `SDN.Audit`:

```sh
pveum role modify UndryxServer --privs "SDN.Audit" --append 1
```

**Eigenes Zertifikat:** Nutzt ein Host für die Weboberfläche ein eigenes Zertifikat, zum Beispiel von Let's Encrypt, trage in `PVE_URLS` den Namen aus dem Zertifikat ein. Bei einer öffentlichen CA die Zeile `PVE_CA_FILE` löschen, sonst dort die passende CA angeben. Der Update Agent nutzt weiter die CA des Clusters: `HELPER_CA_FILE=/etc/proxmoxmanager/pve-root-ca.pem`.

## Entfernen

Auf dem Host, auf dem der Container liegt, mit der VMID des Containers. Das löscht auch alle Einstellungen der App. [Ältere Installationen](#alte-namen) nutzen `proxmoxmanager@pve`.

```sh
pct stop <VMID>
pct destroy <VMID>
pveum user token remove undryx-server@pve app-<VMID>
```

Hast du den Update Agent eingerichtet, entferne ihn auf jedem Host einzeln, siehe [Update Agent entfernen](update-agent.md#entfernen).

## Fehlerbehebung

| Problem | Lösung |
|---|---|
| Die Seite öffnet sich nicht | Hat der Container eine IP? `journalctl -u proxmoxmanager-setup -n 20` zeigt es |
| Die IP hat sich geändert | Container neu starten, dann passt das Zertifikat wieder. Danach den Update Agent auf jedem Host neu installieren, er kennt nur die alte IP |
| Der Code vom Smartphone wird immer abgelehnt | Die Uhrzeit stimmt nicht. Der Container nimmt die Zeit vom Host, dort zeigt `timedatectl` sie an |
| Kein Zugriff auf das Smartphone und keine Wiederherstellungscodes | In der Konsole des Containers `undryx-passwort` ausführen und die Zwei-Faktor-Anmeldung ausschalten |
| Root-Passwort vergessen | Auf dem Host `pct exec <VMID> -- passwd` ausführen, der Container muss laufen |
| Die App erreicht Proxmox nicht | Firewall oder VLAN: Port 8006 vom Container zu den Hosts freigeben |

| Meldung in der App | Ursache |
|---|---|
| Das Zertifikat von Proxmox ist nicht vertrauenswürdig | Falsche CA, oder die Adresse in `PVE_URLS` steht nicht im Zertifikat des Hosts |
| Proxmox lehnt den API-Token ab | `PVE_TOKEN_ID` oder `PVE_TOKEN_SECRET` stimmt nicht |
| Dem API-Token fehlen Rechte | Nutzer oder Token hat die Rolle `UndryxServer` nicht mehr. Prüfe das in Proxmox unter „Berechtigungen“ |
| Dem API-Token fehlt das Recht zum Steuern | `VM.PowerMgmt` fehlt in der Rolle |
| Keine Dienste sichtbar | `VM.Audit` fehlt für Nutzer oder Token |

## Bekannte Grenzen

- Ob und wann ein Backup erfolgreich war, liest die App aus den Protokollen von Proxmox. Ob die Datei noch vorhanden ist, prüft der Update Agent ab v1.4.0. Ohne ihn, oder wenn ein Speicher für Backups nicht erreichbar ist, erkennt die App eine gelöschte Datei nicht. Ob sich ein Backup wiederherstellen lässt, prüft sie nie.
- Den Füllstand der Platte meldet Proxmox nur bei Containern, nicht bei VMs.
