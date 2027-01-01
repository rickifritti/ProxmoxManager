# Sicherheit

[English](security.md) · **Deutsch**

Hier steht, wie Undryx Server aufgebaut ist, was er darf, was im schlimmsten Fall passieren kann und wie du ihn absicherst. Stand: v1.4.1.

Undryx Server ist ein Hobbyprojekt. Eine unabhängige Prüfung gab es bisher nicht. Eine Lücke gefunden? [So meldest du sie privat](../SECURITY.de.md).

- [Das Wichtigste in Kürze](#das-wichtigste-in-kürze)
- [Aufbau](#aufbau)
- [Berechtigungen](#berechtigungen)
- [Was passieren kann](#was-passieren-kann)
- [Absichern](#absichern)
- [Backup und Wiederherstellung](#backup-und-wiederherstellung)
- [Im Notfall](#im-notfall)
- [Releases und Updates](#releases-und-updates)

## Das Wichtigste in Kürze

1. **Gib die App nie im Internet frei.** Für unterwegs nimmst du ein VPN.
2. **Schalte die Zwei-Faktor-Anmeldung ein.** Jeder Login hat vollen Zugriff auf die App.
3. **Behandle Backups des Containers wie ein Passwort.** Die Schlüssel liegen darin.
4. **Der Update Agent läuft als root auf dem Host.** Er ist optional. Die Übersicht und das Starten und Stoppen funktionieren auch ohne ihn.

## Aufbau

```mermaid
flowchart LR
    B["Dein Browser"]
    N["Internet<br>GitHub, ntfy und andere"]
    subgraph C["Container undryx-server"]
        A["App<br>ohne root-Rechte"]
    end
    subgraph H["Jeder Proxmox-Host"]
        P["Proxmox-API"]
        U["Update Agent<br>root, freiwillig"]
        G["Deine Container"]
    end
    B -- "Port 443<br>Passwort, zweiter Faktor" --> A
    A -- "Port 8006<br>API-Schlüssel" --> P
    A -- "Port 8010<br>Token dieses Hosts" --> U
    U -- "feste Befehle" --> G
    A -- "HTTPS" --> N
```

Alle Verbindungen der App sind verschlüsselt. Die einzige Ausnahme ist ein eigener ntfy-Server, wenn du ihn ohne HTTPS einträgst. Bei Proxmox und beim Agent prüft sie immer auch das Zertifikat. Einen Schalter dagegen gibt es nicht.

| Teil | Wie er begrenzt ist |
|---|---|
| Container | Unprivilegiert. SSH ist aus. Nach außen ist nur Port 443 offen, siehe [Härtung](#härtung-des-containers) |
| App | Läuft unter einem eigenen Nutzer ohne root-Rechte. Ihren eigenen Code und die Dateien des Systems kann sie nicht ändern |
| Zugriff auf Proxmox | Eigener API-Schlüssel mit wenigen Rechten. Die Grenzen setzt Proxmox selbst |
| Update Agent | Root. Die Grenzen setzt sein eigenes Programm, nicht Proxmox. Er antwortet nur der IP der App und nur mit Token |

### Härtung des Containers

**Die App** ist ab v1.4.1 stärker abgeschottet. Würde sie über eine Lücke übernommen, hätte ein Angreifer so wenig Spielraum wie möglich:

- Sie darf keine anderen Programme starten.
- Sie liest nur ihre eigenen Dateien und den Stand der installierten Pakete. Schreiben darf sie nur in ihren Datenordner.
- Auf Geräte, Kernel-Einstellungen und seltene Systemaufrufe hat sie keinen Zugriff.
- Stürzt sie ab, wird kein Speicherabbild mit Geheimnissen auf der Platte gespeichert.

Was sie zum Arbeiten braucht, bleibt offen: ihre Schlüssel, ihre Datenbank und das Netzwerk.

**Das System:** Mailserver, Cron und Aufgaben ohne Nutzen sind abgeschaltet, Pakete von Debian kommen über `https`, der Container leitet nichts für andere weiter und lehnt Umleitungen aus dem Netzwerk ab. Die Konsole meldet sich nach 15 Minuten ohne Eingabe ab. Schaltest du SSH ein, ist die Anmeldung nur mit einem Schlüssel möglich. Das gilt für Container, die ab v1.4.1 angelegt wurden. Einen älteren stellst du mit [einem Befehl](installation.md#container-aufräumen) um, die Einstellungen von SSH bleiben dabei, wie sie sind.

**Bewusst nicht dabei:** eine Firewall im Container. Von außen erreichbar ist ohnehin nur die App selbst.

### Anmeldung

- **Passwort:** mindestens 12 Zeichen, sehr häufige werden abgelehnt. Gespeichert wird nur ein Hash (scrypt).
- **Sperre:** Nach 5 falschen Versuchen ist die Adresse 15 Minuten gesperrt. Falsche Codes für den zweiten Faktor zählen zusätzlich für den Nutzer.
- **Abmeldung:** nach 7 Tagen ohne Benutzung, spätestens nach 30 Tagen. Ein neues Passwort meldet alle anderen Geräte ab.
- **Log:** Anmeldungen, Fehlversuche und Sperren stehen im [Log des Containers](installation.md#passwörter-und-log).
- **Im Browser:** Das Cookie ist für Skripte nicht lesbar und wird nur über HTTPS übertragen. Jede Änderung braucht einen zusätzlichen Token. Skripte von fremden Seiten sind gesperrt (Content Security Policy), und keine andere Seite kann die App einbetten.
- **Große Anfragen:** Mehr als 512 KB pro Anfrage nimmt die App nicht an, auch nicht bei der Anmeldung.

**Kein HSTS:** Diese Einstellung zwingt Browser zu HTTPS. Browser beachten sie bei IP-Adressen nicht, und so wird die App normalerweise geöffnet. Unverschlüsselt antwortet die App ohnehin nie.

### Schnittstelle für die iPhone-App

Seit v1.4.0 gibt es unter `/api/` eine Schnittstelle für die iPhone-App. Die App ist noch in Entwicklung und nicht im App Store. Die Schnittstelle ist immer aktiv, auch wenn du kein iPhone verbindest.

- **Anmeldung:** wie im Browser, mit derselben Sperre, demselben zweiten Faktor und denselben Fristen für die Abmeldung.
- **Eigener Token:** Das iPhone bekommt bei der Anmeldung einen Token, gespeichert wird nur dessen Hash. Die Anmeldung im Browser gilt hier nicht. Eine fremde Seite in deinem Browser kann die Schnittstelle deshalb nicht in deinem Namen benutzen.
- **Abmelden:** Das iPhone steht unter „Konto“ bei deinen anderen Geräten. Dort kannst du es abmelden, dann bekommt es auch keine Benachrichtigungen mehr.
- **Ohne Anmeldung** verrät sie nur, dass hier Undryx Server läuft, die Nummer der Schnittstelle und das öffentliche Zertifikat der CA. Die Version nennt sie nicht.

### Wo die Geheimnisse liegen

| Was | Wo | Wer es lesen kann |
|---|---|---|
| API-Schlüssel und die Tokens der Agents | `/etc/proxmoxmanager/env` im Container | root im Container und die laufende App |
| Schlüssel der eigenen CA | `/etc/proxmoxmanager/certs/ca.key` im Container | nur root im Container |
| Passwort und Wiederherstellungscodes, nur als Hash | Datenbank in `/var/lib/proxmoxmanager` | root im Container und die App |
| Geheimnis für die Codes vom Smartphone, Thema von ntfy, die Adressen der iPhones bei Apple, der Schlüssel für ihre Nachrichten und ein eigener Schlüssel von Apple, lesbar | dieselbe Datenbank | root im Container und die App |
| Token des Agents | `/etc/proxmoxmanager-helper/token` auf jedem Host | nur root auf dem Host |

Wer auf einem Proxmox-Host root ist, kann auf alles zugreifen, was auf diesem Host liegt. Davor kann sich kein Container schützen.

### Was ins Internet geht

| Ziel | Wofür | Was übertragen wird |
|---|---|---|
| GitHub | neue Versionen von Undryx Server und deinen Apps, mit eingeschalteter Profi-Ansicht auch Sicherheitsmeldungen der Apps | Namen der Projekte |
| GitLab, Codeberg, npm, PyPI und Websites einzelner Hersteller, zum Beispiel Apache und OpenProject | neue Versionen einzelner Apps, nur wenn du sie installiert hast | Namen der Projekte, bei einzelnen auch ein Teil der Version |
| `api.osv.dev`, `www.cisa.gov` | [bekannte Lücken](updates.md#profi-ansicht), nur mit eingeschalteter Profi-Ansicht. Mit dem [Push zu ausgenutzten Lücken](benachrichtigungen.md#ausgenutzte-sicherheitslücken) auch im Hintergrund | Namen und Versionen der Pakete aus Debian und Ubuntu und von bekannten Programmen wie PHP |
| `ntfy.sh` oder dein eigener Server | [Benachrichtigungen](benachrichtigungen.md#was-verschickt-wird), voreingestellt aus | die Nachricht, auf Wunsch ohne Namen |
| `push.undryx.com`, unser Dienst. Er gibt sie an Apple weiter | [Benachrichtigungen](benachrichtigungen.md#einrichten-mit-der-iphone-app) in der iPhone-App, voreingestellt aus | die Nachricht, verschlüsselt und nur für das iPhone lesbar, ob sie dringend ist, und die Adresse des iPhones bei Apple |
| `api.push.apple.com`, `api.sandbox.push.apple.com` | dasselbe, nur mit einem eigenen Schlüssel von Apple | die Nachricht, auf Wunsch ohne Namen, und die Adresse des iPhones bei Apple |
| Paketquellen von Debian | Updates des eigenen Containers, in älteren Containern bis zum [Aufräumen](installation.md#container-aufräumen) über `http` | was `apt` immer überträgt |

Jeder dieser Server sieht deine öffentliche IP. Ein Konto, eine Kennung oder Nutzungsdaten schickt die App nicht mit.

## Berechtigungen

### Der API-Schlüssel in Proxmox

Die Installation legt die Rolle `UndryxServer` an, bis v1.4.0 hieß sie `ProxmoxManager`. Sie gilt für den ganzen Cluster.

| Recht | Wofür | Ohne dieses Recht |
|---|---|---|
| `VM.Audit` | Container und VMs, ihre Einstellungen und Snapshots ansehen | sind keine Dienste sichtbar |
| `Sys.Audit` | Hosts, Aufgaben, Backup-Jobs und deren Protokolle ansehen | funktioniert die App nicht |
| `Datastore.Audit` | Speicher und ihren Verlauf ansehen | fehlen die Speicher |
| `VM.PowerMgmt` | Container und VMs starten, stoppen und neu starten | lässt sich die App [nur lesend nutzen](installation.md#einstellungen-von-hand) |
| `SDN.Audit`, nicht voreingestellt | Bridges auf der Seite eines Hosts ansehen | fehlen nur die Bridges |

**Das darf der Schlüssel nicht:** Container und VMs anlegen, ändern oder löschen, ihre Konsole öffnen, Backups erstellen, wiederherstellen oder löschen, Hosts neu starten, Nutzer und Rechte ändern.

**Das darf er lesen, auch wenn es nicht jeder erwartet:** die Einstellungen aller Container und VMs, samt dem Feld „Notizen“. Trage dort keine Passwörter ein.

### Der Update Agent

Er kennt vier Aufträge: App aktualisieren, Pakete aktualisieren, auf einen eigenen Snapshot zurückrollen und einen eigenen Snapshot löschen. Vor einem Update macht er auf Wunsch einen Snapshot oder ein Backup. Außerdem liest er Versionen, wartende Pakete, welche Backup-Dateien es gibt, den freien Speicher und die letzten Log-Zeilen eines Containers. Bei einem Update prüft er vorher und nachher, ob im Container ein Dienst abgestürzt ist.

Hat der Dienst einen Link oder eine Adresse für den Funktionscheck, ruft der Agent sie nach einem Update auf. Erlaubt sind nur interne IP-Adressen, und Weiterleitungen folgt er nicht. Das Zertifikat des Dienstes prüft er dabei nicht, weil viele Dienste zu Hause ein selbst signiertes haben. Zugangsdaten schickt er nicht mit.

Die ganze Liste mit allen Befehlen zeigt die App unter „Einstellungen“ > „Update Agent“ > „Was darf der Agent?“. Dort siehst du auch, welche Rechte dein API-Schlüssel gerade wirklich hat. Mehr dazu unter [Update Agent](update-agent.md).

### In der App

Jeder Login hat vollen Zugriff. Nutzer, die nur lesen dürfen, gibt es noch nicht. Den eigenen Container kann die App weder ausschalten noch über den Agent aktualisieren.

## Was passieren kann

| Jemand hat … | Das kann er | Das kann er nicht |
|---|---|---|
| **dein Passwort**, ohne zweiten Faktor | Container und VMs stoppen, Updates starten, auf Snapshots von Undryx Server zurückrollen (was seitdem hinzugekommen ist, geht verloren), Logs lesen, dich durch das Einrichten eines zweiten Faktors aussperren | beliebige Befehle ausführen, Backups löschen, die Schlüssel auslesen |
| **ein Gerät, auf dem du angemeldet bist** | dasselbe, aber ohne dich auszusperren | Passwort oder zweiten Faktor ändern, dafür braucht er dein Passwort |
| **die App selbst übernommen**, durch eine Lücke | wie mit dem Passwort, dazu die Schlüssel und die Datenbank lesen | auf dem Host beliebige Befehle ausführen, den Code der App dauerhaft ändern |
| **den API-Schlüssel** | im Rahmen der Rechte oben lesen, starten und stoppen, von jedem Gerät, das Port 8006 erreicht | Updates starten, zurückrollen, Logs aus Containern lesen |
| **den Token eines Agents** | allein nichts, er braucht auch die IP der App. Mit beidem: Aufträge starten und Logs lesen, nur auf diesem Host | beliebige Befehle ausführen, andere Hosts erreichen |
| **einen deiner Container übernommen** | falsche Versionen melden, das Update in diesem Container verändern, die Anmeldeseite aufrufen, wenn dein Netz das zulässt | über den Agent auf andere Container oder den Host zugreifen |
| **das GitHub-Konto des Projekts** | neue Installationen angreifen, denn `install.sh` und diese Anleitung liegen dort | ein Update in deine App bringen, dafür fehlt ihm der [Schlüssel](#releases-und-updates) |
| **root auf einem Proxmox-Host** | alles auf diesem Host | – |

„Das kann er nicht“ beschreibt den vorgesehenen Aufbau. Eine unbekannte Lücke kann das ändern. Am schwersten wäre sie im Update Agent, weil er als root läuft.

**Davor schützt Undryx Server nicht:**

- **Schadcode in den Updates deiner Apps.** Der Agent startet den Update-Befehl, den der Container mitbringt. Was dieser lädt, prüft er nicht. Mit einem Snapshot kannst du den vorherigen Stand wiederherstellen.
- **Privilegierte Container.** Sie sind schwächer vom Host getrennt, mit und ohne Undryx Server.
- **Die erste Installation.** Sie prüft die Prüfsumme, aber noch keine Signatur.
- **Eine übergangene Warnung im Browser.** Ohne eingerichtetes Zertifikat bemerkst du nicht, wenn jemand in deinem Netz die Verbindung abfängt.

## Absichern

Das Wichtigste zuerst:

- [ ] **Kein Zugriff aus dem Internet:** keine Portfreigabe im Router, kein öffentlicher Tunnel. Unterwegs per VPN, zum Beispiel WireGuard.
- [ ] **Zwei-Faktor-Anmeldung** unter „Konto“ einschalten. Die Wiederherstellungscodes gehören nicht auf das Smartphone.
- [ ] **Auch Proxmox selbst** mit einem zweiten Faktor schützen. Wer dort root ist, braucht Undryx Server nicht.
- [ ] **[Zertifikat einrichten](installation.md#4-optional-geräte-einrichten)** auf jedem Gerät. Danach ist eine Warnung im Browser ein echtes Warnzeichen.
- [ ] **Updates einspielen:** Undryx Server, den Update Agent und [Debian im Container](updates.md#container-von-undryx-server).
- [ ] **Sicherheitsbericht ansehen:** „Einstellungen“ > „Sicherheitsbericht“ zeigt, [was offen ist](ueberwachen.md#sicherheitsbericht). Gib ihn nur an Personen weiter, denen du vertraust.
- [ ] **Netz begrenzen**, siehe unten.
- [ ] **Backups schützen**, siehe [nächster Abschnitt](#backup-und-wiederherstellung).
- [ ] **Nur einrichten, was du brauchst:** Den Update Agent nur auf Hosts, deren Container du aus der App aktualisieren willst. Für den reinen Lesezugriff reicht der API-Schlüssel [ohne `VM.PowerMgmt`](installation.md#einstellungen-von-hand). Updates über den Agent sind damit weiterhin möglich, installiere ihn in diesem Fall nicht.

### Welche Verbindungen es braucht

| Von | Nach | Port | Wofür |
|---|---|---|---|
| deinen Geräten | Container der App | 443 | Bedienung |
| Container der App | jedem Proxmox-Host | 8006 | Proxmox-API |
| Container der App | jedem Host mit Update Agent | 8010 | Update Agent |
| Container der App | Internet | 443, für Debian auch 80 | siehe [Was ins Internet geht](#was-ins-internet-geht) |
| Host mit Update Agent | deinen Diensten | deren Port | Funktionscheck nach einem Update |

Alles andere kannst du in deiner Firewall sperren. Port 443 der App brauchen nur deine eigenen Geräte, keine Gäste, Kameras oder smarten Steckdosen. Port 8010 sperrt der Agent selbst für alle außer der App.

**Reverse Proxy davor?** Dann sieht die App bei jeder Anmeldung nur dessen Adresse. Fünf falsche Versuche sperren dann alle für 15 Minuten aus, und im Log steht nicht mehr, woher sie kamen.

## Backup und Wiederherstellung

### Was der Container enthält

Namen, Links und Favoriten deiner Dienste, Zeitpläne samt Verlauf, Benachrichtigungen, dein Login und alle [Geheimnisse](#wo-die-geheimnisse-liegen). Deine anderen Container hängen nicht davon ab. Fällt Undryx Server aus, laufen sie weiter.

### Sichern

Nimm den Container `undryx-server` in deinen normalen Backup-Job in Proxmox auf. Weitere Schritte sind nicht nötig.

**Wer das Backup lesen kann, hat die Schlüssel.** Dazu gehört auch der Schlüssel der CA, der deine Geräte vertrauen. Damit lassen sich gültige Zertifikate für alle privaten IP-Adressen ausstellen. Deshalb:

- Gib nur Personen Zugriff auf den Speicher, denen du auch root auf deinen Hosts anvertrauen würdest.
- Wird das Backup außerhalb deines Zuhauses gespeichert, verschlüssele es. Der Proxmox Backup Server kann das, bevor die Daten deinen Host verlassen.

Vor jedem Update sichert die App ihre Datenbank selbst und stellt sie wieder her, wenn die neue Version nicht startet. Das ersetzt kein Backup, denn die Kopie liegt im selben Container.

### Wiederherstellen

**Verwende dieselbe VMID und dieselbe IP.** Dann passt alles sofort wieder zusammen: Der API-Schlüssel ist im Cluster gespeichert und nicht im Container, und die Agents kennen die App an ihrer IP.

1. Das Backup in Proxmox wiederherstellen:
   - **Den Container gibt es noch:** stoppen, anklicken, „Backup“ öffnen, das Backup auswählen und „Wiederherstellen“. Das überschreibt ihn, erstelle also vorher ein neues Backup, wenn er noch läuft.
   - **Es gibt ihn nicht mehr:** den Speicher mit den Backups anklicken, „Backups“ öffnen, das Backup auswählen, „Wiederherstellen“ und die alte VMID eintragen.
2. Den Container starten. Es darf nie eine zweite Kopie davon laufen, sonst starten Zeitpläne doppelt.
3. Anmelden. Es gelten Passwort und zweiter Faktor vom Zeitpunkt des Backups.
4. Unter „Einstellungen“ > „Update Agent“ nachsehen, ob jeder Host „Aktuell“ ist.

| Was anders ist | Was zu tun ist |
|---|---|
| Andere VMID | **Unbedingt anpassen**, sonst schützen App und Agent den falschen Container: `OWN_VMID` in `/etc/proxmoxmanager/env` ändern, `systemctl restart proxmoxmanager`, danach den Agent auf jedem Host neu installieren |
| Andere IP | Den Agent auf jedem Host neu installieren. Das Zertifikat erneuert der Container beim Start selbst |
| Token oder API-Schlüssel nach dem Backup erneuert | Neu eintragen, siehe [Update Agent](update-agent.md#in-der-app-einrichten) und [API-Key](installation.md#api-key) |
| Proxmox ganz neu aufgesetzt | Rolle, Nutzer, Schlüssel und CA fehlen dort. Dann ist eine [neue Installation](installation.md) der einfachere Weg |

**Kein Backup vorhanden?** Installiere Undryx Server neu und richte den Agent auf jedem Host neu ein. Verloren sind nur die Einstellungen in der App. Den alten API-Schlüssel löscht `pveum user token remove undryx-server@pve app-<alte VMID>` auf einem Host. Wurde die App mit v1.4.0 oder früher installiert, heißt der Nutzer `proxmoxmanager@pve`.

## Im Notfall

**Nur das Passwort ist bekannt geworden:** Unter „Konto“ ändern. Das meldet alle anderen Geräte ab. Kannst du dich nicht mehr anmelden, hilft `undryx-passwort` in der Konsole des Containers. Es kann auch den zweiten Faktor ausschalten.

**Du glaubst, jemand war in der App oder im Container:** Sperre zuerst alle Zugänge. `<VMID>` ist die Nummer des Containers.

1. App anhalten, auf dem Host, auf dem der Container liegt:

   ```sh
   pct stop <VMID>
   ```

2. API-Schlüssel sperren, auf einem beliebigen Host. Wurde die App mit v1.4.0 oder früher installiert, heißt der Nutzer `proxmoxmanager@pve`:

   ```sh
   pveum user token remove undryx-server@pve app-<VMID>
   ```

3. Update Agent anhalten, auf jedem Host. Sein Dienst heißt dort `proxmoxmanager-helper`:

   ```sh
   systemctl disable --now proxmoxmanager-helper
   ```

4. Nachsehen, was passiert ist:

   | Wo | Was dort steht |
   |---|---|
   | `journalctl -u proxmoxmanager-helper` auf jedem Host | jeder Auftrag an den Agent mit VMID |
   | Aufgaben in Proxmox | was der Nutzer `undryx-server@pve` gestartet und gestoppt hat |
   | `journalctl -u proxmoxmanager` im Container | Anmeldungen mit Adresse. Dafür muss er laufen, trenne vorher in Proxmox sein Netz |

5. Neu anfangen: Installiere Undryx Server neu, statt den alten Container weiterzubenutzen. Entferne vorher den Agent auf [jedem Host](update-agent.md#entfernen), dann bekommt er bei der Einrichtung einen neuen Token. Entferne auch das alte Zertifikat „Undryx Server CA“ (bis v1.4.0 „ProxmoxManager CA“) von deinen Geräten.

Liegt es an einer Lücke in Undryx Server, [melde sie bitte privat](../SECURITY.de.md).

## Releases und Updates

- **Signatur:** Jedes Release ist mit einem Schlüssel signiert, der nicht auf GitHub liegt. Er ist mit einer Passphrase verschlüsselt. Die App installiert ein Update nur, wenn die Signatur zum Schlüssel der laufenden Version passt. Der Befehl für den Update Agent prüft sie ebenfalls.
- **Erneut gebaut:** GitHub baut nur einen Entwurf. Vor dem Signieren wird das Release auf einem separaten Rechner ein zweites Mal gebaut und Datei für Datei verglichen.
- **Unveränderlich:** Die Dateien eines veröffentlichten Releases lassen sich nicht mehr austauschen.
- **Nie rückwärts:** Die App nimmt nur höhere Versionen an. Eine alte Version mit bekannten Lücken lehnt sie ab.
- **Kein stilles Update:** Undryx Server aktualisiert sich nur, wenn du es startest.
- **Beta-Versionen:** voreingestellt aus. Sie sind signiert wie jedes Release. Die App kann nur wählen, ob Betas dabei sind, aber keine bestimmte Version und keine andere Adresse.
- **Tests:** Schlägt vor einem Release ein Test fehl, entsteht keines.
- **Fremde Komponenten:** GitHub prüft sie jede Woche auf bekannte Lücken. Jedem Release liegt eine Liste aller Komponenten bei (SBOM). [So schnell kommen Korrekturen](../SECURITY.de.md#wie-schnell-eine-korrektur-kommt).

**Selbst prüfen:** Der [Befehl für den Update Agent](update-agent.md#1-host-agent-installieren) zeigt, wie du die Signatur von `SHA256SUMS` prüfst. Darin steht die Prüfsumme jeder Datei, auch die von `install.sh` und der Liste der Komponenten.
