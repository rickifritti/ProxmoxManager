# ProxmoxManager

Eine einfache Web-Oberfläche für deinen Proxmox-Cluster zu Hause, für Mac und iPhone:

- **Sehen**, ob alles läuft und was dich braucht
- **Steuern:** Container und VMs starten, herunterfahren, neu starten
- **Updaten:** Container aus den Community Scripts aktualisieren, mit Snapshot oder Backup davor
- **OS-Updates:** Die Pakete von Debian und Ubuntu in den Containern aktualisieren, getrennt von den Apps
- **Zeitpläne:** Updates laufen nachts von selbst, das Ergebnis steht morgens auf der Startseite
- **Backups im Blick:** Eine Ampel zeigt pro Dienst, ob und wann das letzte Backup geklappt hat
- **Netzwerk:** Alle Container und VMs nach Netz und VLAN, mit IP-Adresse und Suche

ProxmoxManager läuft in einem eigenen kleinen Container auf Proxmox. Auf Mac und iPhone öffnest du nur die Adresse im Browser, installieren musst du dort nichts.

> **Stand:** frühe Testversion. Installation, Container-Updates mit Snapshot (einzeln und mehrere nacheinander), Zurückrollen, Zeitpläne, die Backup-Ampel und die Netzwerk-Seite laufen auf einem echten Proxmox. OS-Updates sind dort erst mit einem Container erprobt, das automatische Löschen alter Update-Snapshots noch nicht. Probiere Updates zuerst an unwichtigen Containern.

## So sieht es aus

Alle Bilder stammen aus dem Demo-Modus mit erfundenen Beispieldaten. Die Leiste „Demo“ ganz oben gibt es im echten Betrieb nicht.

**Übersicht:** Oben steht sofort, ob alles läuft oder was dich braucht.

![Übersicht mit vier Problemen und den Karten der Dienste](docs/bilder/uebersicht.png)

**Dunkel, mit etwas Proxmox-Orange:** folgt dem Gerät oder lässt sich unter „Einstellungen“ fest wählen.

![Übersicht im dunklen Design](docs/bilder/uebersicht-dunkel.png)

| Ein Dienst im Detail | Mehrere Container updaten |
|---|---|
| ![Seite von Jellyfin mit Zustand, Knöpfen und Update](docs/bilder/dienst.png) | ![Update-Seite mit ausgewählten Containern](docs/bilder/updates.png) |

**OS-Updates:** Wie viele Pakete warten, und wie viele davon sind Sicherheitsupdates? Siehe [OS-Updates](#os-updates).

<img src="docs/bilder/os-updates.png" width="560" alt="Seite Updates mit dem Reiter OS, bei jedem Container steht die Zahl der Pakete">

**Zeitpläne:** Updates täglich, wöchentlich oder monatlich von selbst laufen lassen, siehe [Updates nach Zeitplan](#updates-nach-zeitplan).

<img src="docs/bilder/zeitplaene.png" width="560" alt="Seite Zeitpläne mit einem Plan für Apps und einem für das OS">

**Backups und Speicher:** Die Ampel zeigt, was gesichert ist. Die Prognose sagt, wann ein Speicher voll ist.

| Backups | Speicher |
|---|---|
| ![Backup-Seite, fehlgeschlagene und zu alte Backups stehen oben](docs/bilder/backups.png) | ![Speicher-Seite mit Füllstand und Prognose](docs/bilder/speicher.png) |

**Netzwerk:** Welcher Dienst hat welche IP, in welchem VLAN und auf welchem Host? Doppelt vergebene IPs fallen sofort auf. Zu finden im Abschnitt „Netzwerk“ jedes Dienstes unter „Alle Netze ansehen“. Die IP von VMs kann ProxmoxManager nicht sehen.

<img src="docs/bilder/netzwerk.png" width="560" alt="Seite Netzwerk mit allen Diensten nach IP sortiert und einem Hinweis auf eine doppelte IP">

**Suche mit Cmd+K oder Strg+K**, auch für Aktionen: „jelly neu“ startet Jellyfin neu.

![Suche mit dem Treffer „Jellyfin neu starten“](docs/bilder/suche.png)

**Auf dem iPhone:**

<p>
  <img src="docs/bilder/iphone-uebersicht.png" width="280" alt="Übersicht auf dem iPhone">
  <img src="docs/bilder/iphone-dienst.png" width="280" alt="Seite eines Dienstes auf dem iPhone">
</p>

## Überblick

| Schritt | Wo | Nötig? |
|---|---|---|
| [1. Installieren](#1-installieren) | Proxmox-Host | Ja |
| [2. Netzwerk einstellen und starten](#2-netzwerk-einstellen-und-starten) | Proxmox-Oberfläche | Ja |
| [3. Anmelden](#3-anmelden) | Browser | Ja |
| [4. Update-Helfer einrichten](#4-update-helfer-einrichten) | Proxmox-Host und Container | Nur für Container-Updates und Logs |
| [5. Weitere Hosts im Cluster](#5-optional-weitere-hosts-im-cluster) | Host 2, 3 und so weiter | Nur im Cluster mit Update-Helfer |

**Einen API-Key musst du nirgends eintragen.** Den legt die Installation selbst an, siehe [API-Key](#api-key).

Du brauchst Proxmox VE 9 und einen Host mit Internet.

**Mehrere Hosts in einem Cluster?** Mach die Schritte 1 bis 4 mit **einem** Host. Die anderen kommen danach in [Schritt 5](#5-optional-weitere-hosts-im-cluster) dazu. Hosts ohne gemeinsamen Cluster kann ein ProxmoxManager nicht zusammen verwalten, dort installierst du ihn auf jedem Host einzeln.

## 1. Installieren

In Proxmox einen Host anklicken, „Shell“ öffnen und als root ausführen. Im Cluster ist egal, welchen du nimmst:

```sh
bash -c "$(curl -fsSL https://github.com/rickifritti/ProxmoxManager/releases/latest/download/install.sh)" -- https://github.com/rickifritti/ProxmoxManager
```

Der Befehl stellt dir zuerst zwei Fragen:

1. **Nummer des Containers (VMID):** Enter nimmt die nächste freie im Cluster.
2. **Root-Passwort:** Das denkst du dir aus, mindestens 8 Zeichen. Beim Tippen siehst du nichts. Du brauchst es später für die Konsole des Containers.

Danach legt er den Container `proxmoxmanager` an und lässt ihn **ausgeschaltet**.

**Notiere dir aus der Ausgabe das Passwort für ProxmoxManager.** Es wird nur dieses eine Mal angezeigt.

Speicher und Bridge wählt das Skript selbst. Willst du sie vorgeben, hänge zum Beispiel `--vmid 150 --storage local-lvm --bridge vmbr0` an.

## 2. Netzwerk einstellen und starten

In Proxmox den neuen Container anklicken, dann „Netzwerk“ > `net0` > „Bearbeiten“:

| Feld | Automatische IP | Feste IP (empfohlen) |
|---|---|---|
| VLAN-Tag | leer, oder deine VLAN-Nummer | leer, oder deine VLAN-Nummer |
| IPv4 | DHCP (voreingestellt) | Statisch, z. B. `192.168.1.50/24` |
| Gateway | leer | z. B. `192.168.1.1` |

Für den Update-Helfer muss die IP immer gleich bleiben. Nimm dafür eine feste IP, oder reserviere sie im Router.

Jetzt den Container **starten**.

Liegt er in einem anderen VLAN als die Proxmox-Hosts, muss deine Firewall ihn zu den Hosts auf Port 8006 lassen, für den Update-Helfer auch auf Port 8010.

## 3. Anmelden

Nach etwa einer Minute im Browser öffnen:

```
https://<IP des Containers>
```

Die IP zeigt auch die Konsole des Containers, sobald du dich dort als `root` anmeldest. Auf der Anmeldeseite ist der Name `admin` und das Passwort das aus der Ausgabe in Schritt 1.

- **Der Browser warnt vor dem Zertifikat.** Das ist normal, du kannst die Warnung bestätigen. Dauerhaft weg geht sie in ProxmoxManager unter „Einstellungen“ > „Zertifikat laden“.
- **Als Symbol auf dem iPhone:** in Safari „Teilen“ > „Zum Home-Bildschirm“.

Übersicht und Steuern funktionieren jetzt.

## 4. Update-Helfer einrichten

Nur nötig, wenn du Container aus ProxmoxManager heraus updaten oder ihre Logs sehen willst. Proxmox erlaubt das nicht über den API-Key, deshalb läuft dafür ein kleines Programm auf dem Host.

ProxmoxManager zeigt dir die fertigen Befehle, deine IPs stehen schon darin:

1. In ProxmoxManager „Einstellungen“ > „Update-Helfer“ öffnen.
2. Oben prüfen, ob IP und VMID von ProxmoxManager stimmen.
3. Beim ersten Host die drei Schritte nacheinander kopieren und einfügen. Über jedem Befehl steht, ob er in die Shell des **Hosts** oder in die Konsole des **Containers** `proxmoxmanager` gehört.
4. Nach dem letzten Schritt steht beim Host „Aktuell“. **Mit nur einem Host bist du jetzt fertig.**

<img src="docs/bilder/update-helfer.png" width="560" alt="Seite Update-Helfer mit einem aktuellen Host und dem Befehl für einen veralteten">

Lieber alles von Hand? Das steht in [Update-Helfer einrichten](docs/update-helfer.md).

## 5. Optional: Weitere Hosts im Cluster

Nur nötig, wenn dein Cluster mehrere Hosts hat und du auch deren Container updaten oder ihre Logs sehen willst. ProxmoxManager selbst installierst du **nicht** noch einmal.

Schritt 4 muss fertig sein. Dann stehen unter „Einstellungen“ > „Update-Helfer“ auch die Befehle für alle anderen Hosts, zwei Schritte pro Host. Den Token holt der Befehl selbst vom ersten Host.

- **Welche Hosts erscheinen?** Alle aus deinem Proxmox-Cluster, neue von selbst. Hosts außerhalb des Clusters kennt ProxmoxManager nicht.
- **Kam ein Host erst nach der Installation von ProxmoxManager in den Cluster?** Dann häng seine Adresse in `/etc/proxmoxmanager/env` auch an `PVE_URLS` an, zum Beispiel `,https://192.168.1.13:8006`. So kann ProxmoxManager auch ihn fragen, wenn ein anderer Host ausfällt.

## API-Key

Es gibt zwei Schlüssel. Beide stehen im Container in `/etc/proxmoxmanager/env` und gelangen nicht in den Browser. Einzige Ausnahme: Den `HELPER_TOKEN` zeigt dir „Einstellungen“ > „Update-Helfer“ nach Eingabe deines Passworts für 30 Sekunden.

| Schlüssel | Wofür | Eintragen? |
|---|---|---|
| `PVE_TOKEN_ID` und `PVE_TOKEN_SECRET` | Proxmox-API: lesen, starten und stoppen | Nein, macht die Installation |
| `HELPER_TOKEN` | Update-Helfer | Ja, einmal in Schritt 4 |

**Den API-Key erneuern**, zum Beispiel wenn er bekannt geworden ist. Auf einem Proxmox-Host, hier für die VMID `150`:

```sh
pveum user token remove proxmoxmanager@pve app-150
pveum user token add proxmoxmanager@pve app-150 --privsep 1
pveum acl modify / --tokens 'proxmoxmanager@pve!app-150' --roles ProxmoxManager
```

Der zweite Befehl zeigt unter `value` den neuen Schlüssel. Trage ihn im Container in `/etc/proxmoxmanager/env` bei `PVE_TOKEN_SECRET` ein, dann `systemctl restart proxmoxmanager`.

## Im Alltag

Alles in der Konsole des Containers, angemeldet als `root` mit deinem Passwort aus Schritt 1:

| Was | Befehl |
|---|---|
| Neueste Version von ProxmoxManager holen | `update` |
| Passwort für die Anmeldung im Browser ändern | `proxmoxmanager-passwort` |
| Root-Passwort ändern | `passwd` |
| Einstellungen ändern | `nano /etc/proxmoxmanager/env`, danach `systemctl restart proxmoxmanager` |
| Log ansehen | `journalctl -u proxmoxmanager -n 50` |

`update` sichert vorher die Datenbank. Startet die neue Version nicht, kommt die alte zurück. Meldet es, dass sich der Update-Helfer geändert hat, mach danach auf jedem Host weiter mit [Update-Helfer aktualisieren](#update-helfer-aktualisieren).

## Update-Helfer aktualisieren

Ist ein Helfer veraltet, steht es auf der Startseite von ProxmoxManager. Unter „Einstellungen“ > „Update-Helfer“ findest du für jeden Host den fertigen Befehl: kopieren, in Proxmox den **Host** anklicken, „Shell“ öffnen und einfügen.

**Das kann bis zu 3 Minuten dauern, ohne dass etwas angezeigt wird.** Nicht abbrechen. Fertig ist es, wenn „Der Helfer läuft auf …“ erscheint.

Läuft auf dem Host gerade ein Update, bricht der Befehl ab. Starte ihn dann später noch einmal.

## OS-Updates

Ein App-Update erneuert nur die App im Container, zum Beispiel n8n. Die Pakete von Debian oder Ubuntu darunter aktualisierst du unter „Updates“ > „OS“. Das entspricht `apt update` und `apt upgrade`. Dafür muss der [Update-Helfer](#4-update-helfer-einrichten) laufen.

- **Welche Container:** alle mit Debian oder Ubuntu, auch ohne Community Scripts. Alpine, VMs, die Proxmox-Hosts und den Container `proxmoxmanager` selbst aktualisierst du weiter von Hand.
- **Neustart:** Der Container startet danach neu, wenn seine Programme sonst alte Pakete weiter nutzen würden. Der Dienst ist dann kurz weg.
- **Pakete aus anderen Quellen:** Manche Apps sind selbst ein Paket, zum Beispiel OpenProject oder Grafana. Sie werden mit aktualisiert. ProxmoxManager zeigt vorher, welche das sind.
- **Ein Snapshot pro Container:** Ein OS-Update ersetzt den Snapshot vom letzten App-Update und umgekehrt. Zurückrollen kannst du nur das jeweils letzte Update.
- **Neue Hauptversion**, zum Beispiel von Debian 12 auf 13: Das macht ProxmoxManager nicht.

## Updates nach Zeitplan

Dafür muss der [Update-Helfer](#4-update-helfer-einrichten) laufen. In ProxmoxManager „Updates“ > „Zeitpläne“ > „Neuer Zeitplan“ öffnen und wählen, ob er Apps oder das OS aktualisiert, wann er läuft und für welche Container er gilt. Für beides legst du zwei Zeitpläne an.

- **Vorher sichern:** Du wählst pro Zeitplan Snapshot, Backup, Nichts oder „Wie beim Dienst“. „Wie beim Dienst“ nimmt die Einstellung jedes Containers und macht einen Snapshot, wenn dort „Nichts“ steht. Container, die einen Ordner vom Host nutzen, bekommen statt eines Snapshots ein Backup.
- **Nur echte Updates:** Container ohne neue oder mit unbekannter Version bleiben unberührt.
- **Etwas anderes läuft gerade?** Bei anderen Updates oder einem Backup wartet der Zeitplan bis zu 2 Stunden. Danach fällt der Termin aus, und die Startseite nennt den Grund.
- **ProxmoxManager war aus?** Verpasste Termine werden nicht nachgeholt.
- **Ein Update ist fehlgeschlagen?** ProxmoxManager rollt nie von selbst zurück. Den Knopf „Zurückrollen“ findest du auf der Seite des Dienstes.

## Wenn etwas nicht klappt

| Problem | Lösung |
|---|---|
| Root-Passwort vergessen | Auf dem Proxmox-Host `pct exec <VMID> -- passwd` ausführen, der Container muss laufen |
| Die Seite öffnet sich nicht | Hat der Container eine IP? `journalctl -u proxmoxmanager-setup -n 20` zeigt es |
| Die IP hat sich geändert | Container neu starten, dann passt das Zertifikat wieder |
| ProxmoxManager erreicht Proxmox nicht | Firewall oder VLAN: Port 8006 vom Container zu den Hosts freigeben |
| „Der Update-Befehl geht hier nicht“ | ProxmoxManager aktualisiert nur Container mit dem Tag `community-script`. Stammt der Container aus den Community Scripts, ergänze das Tag in Proxmox. VMs gehen nicht |
| „Der Update-Helfer fehlt“ | Richte ihn unter „Einstellungen“ > „Update-Helfer“ ein |
| „Der Update-Helfer lehnt die App ab“ | Der Token ist falsch, zum Beispiel weil du den Helfer entfernt und neu installiert hast. Oder ProxmoxManager hat eine andere IP als bei der Installation des Helfers. Die Befehle zur Reparatur stehen unter „Einstellungen“ > „Update-Helfer“ |

## Mehr dazu

- [Installation im Detail](docs/installation.md): weitere Einstellungen, eigenes Zertifikat, Entfernen
- [Update-Helfer im Detail](docs/update-helfer.md): was er darf, weitere Hosts, Fehlermeldungen
- [Entwicklung](docs/entwicklung.md): Demo ohne Proxmox, Tests, Stand des Projekts
