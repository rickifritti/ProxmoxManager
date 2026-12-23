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

**Schreib dir zuerst diese Werte auf:**

| Wert | Beispiel | Wo du ihn findest |
|---|---|---|
| Name des Hosts | `pve-1` | in Proxmox in der Liste links |
| IP des Hosts | `192.168.1.11` | Host anklicken > „System“ > „Netzwerk“ |
| IP von ProxmoxManager | `192.168.1.50` | die Adresse, die du im Browser öffnest |
| VMID von ProxmoxManager | `150` | die Zahl bei `proxmoxmanager` in der Liste links |

### 4.1 Host: Helfer installieren

In Proxmox den **Host** anklicken und „Shell“ öffnen. Zuerst deine drei Werte eintragen, jede Zeile mit Enter abschließen:

```sh
HOST_IP=192.168.1.11      # IP des Hosts
MANAGER_IP=192.168.1.50   # IP von ProxmoxManager
MANAGER_VMID=150          # VMID von ProxmoxManager
```

Dann in derselben Shell unverändert kopieren:

```sh
mkdir -p /root/proxmoxmanager-helper &&
curl -fsSL https://github.com/rickifritti/ProxmoxManager/releases/latest/download/proxmoxmanager-helper.tar.gz | tar -xz -C /root/proxmoxmanager-helper &&
sh /root/proxmoxmanager-helper/install.sh "$HOST_IP" "$MANAGER_IP" "$MANAGER_VMID"
```

Es hat geklappt, wenn „Der Helfer läuft auf …“ erscheint.

### 4.2 Host: Token kopieren

In derselben Shell den Token anzeigen und kopieren:

```sh
cat /etc/proxmoxmanager-helper/token; echo
```

### 4.3 Container `proxmoxmanager`: Host und Token eintragen

Jetzt den **Container** `proxmoxmanager` anklicken, „Konsole“ öffnen und als `root` anmelden:

```sh
nano /etc/proxmoxmanager/env
```

Ganz unten die Zeilen `# HELPERS=` und `# HELPER_TOKEN=` durch diese zwei ersetzen, ohne `#` am Anfang:

```sh
HELPERS=pve-1=https://192.168.1.11:8010
HELPER_TOKEN=<Token aus 4.2>
```

`pve-1` ist der Name des Hosts, dahinter steht die IP **des Hosts**, nicht die von ProxmoxManager. `:8010` bleibt stehen.

Speichern mit Strg+O und Enter, schließen mit Strg+X. Dann:

```sh
systemctl restart proxmoxmanager
```

### 4.4 Prüfen

In ProxmoxManager steht auf der Seite des Hosts „Update-Helfer: Verbunden“. **Mit nur einem Host bist du jetzt fertig.**

## 5. Optional: Weitere Hosts im Cluster

Nur nötig, wenn dein Cluster mehrere Hosts hat und du auch deren Container updaten oder ihre Logs sehen willst. ProxmoxManager selbst installierst du **nicht** noch einmal.

Schritt 4 muss fertig sein. „Host 1“ ist der Host aus Schritt 4. Das Beispiel richtet Host 2 ein, `pve-2` mit der IP `192.168.1.12`.

### 5.1 Host 2: Helfer installieren

In Proxmox **Host 2** anklicken und „Shell“ öffnen. Zuerst deine vier Werte eintragen, jede Zeile mit Enter abschließen:

```sh
HOST1_IP=192.168.1.11     # IP von Host 1, von dort kommt der Token
HOST_IP=192.168.1.12      # IP von Host 2
MANAGER_IP=192.168.1.50   # IP von ProxmoxManager, wie in Schritt 4
MANAGER_VMID=150          # VMID von ProxmoxManager, wie in Schritt 4
```

Dann in derselben Shell unverändert kopieren:

```sh
mkdir -p /root/proxmoxmanager-helper &&
curl -fsSL https://github.com/rickifritti/ProxmoxManager/releases/latest/download/proxmoxmanager-helper.tar.gz | tar -xz -C /root/proxmoxmanager-helper &&
scp "root@$HOST1_IP:/etc/proxmoxmanager-helper/token" /root/proxmoxmanager-helper/token &&
sh /root/proxmoxmanager-helper/install.sh "$HOST_IP" "$MANAGER_IP" "$MANAGER_VMID" &&
rm /root/proxmoxmanager-helper/token
```

Fragt der Befehl „Are you sure you want to continue connecting“, tippe `yes`. Fragt er nach einem Passwort, ist das Root-Passwort von Host 1 gemeint.

### 5.2 Container `proxmoxmanager`: Host 2 ergänzen

In der Konsole des **Containers** `proxmoxmanager`:

```sh
nano /etc/proxmoxmanager/env
```

In der Zeile `HELPERS` Host 2 hinten anhängen, mit Komma und ohne Leerzeichen. `HELPER_TOKEN` bleibt unverändert, alle Hosts nutzen denselben Token.

```sh
HELPERS=pve-1=https://192.168.1.11:8010,pve-2=https://192.168.1.12:8010
```

Speichern mit Strg+O und Enter, schließen mit Strg+X. Dann:

```sh
systemctl restart proxmoxmanager
```

### 5.3 Prüfen

In ProxmoxManager steht auch auf der Seite von Host 2 „Update-Helfer: Verbunden“.

### 5.4 Host 3, 4 und so weiter

Für jeden weiteren Host 5.1 bis 5.3 wiederholen:

- **In 5.1** ändert sich nur `HOST_IP`. `HOST1_IP` bleibt immer die IP von Host 1.
- **In 5.2** hängst du den Host wieder hinten an dieselbe Zeile an:

```sh
HELPERS=pve-1=https://192.168.1.11:8010,pve-2=https://192.168.1.12:8010,pve-3=https://192.168.1.13:8010
```

**Kam der Host erst nach der Installation von ProxmoxManager in den Cluster?** Dann häng seine Adresse in derselben Datei auch an `PVE_URLS` an, zum Beispiel `,https://192.168.1.13:8006`. So kann ProxmoxManager auch ihn fragen, wenn ein anderer Host ausfällt.

## API-Key

Es gibt zwei Schlüssel. Beide stehen im Container in `/etc/proxmoxmanager/env` und gelangen nie in den Browser.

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

Nötig, wenn `update` meldet, dass sich der Update-Helfer geändert hat. Auf **jedem** Host mit Update-Helfer einzeln ausführen.

In Proxmox den **Host** anklicken und „Shell“ öffnen. Zuerst deine drei Werte eintragen, jede Zeile mit Enter abschließen:

```sh
HOST_IP=192.168.1.11      # IP DIESES Hosts, auf jedem Host anders
MANAGER_IP=192.168.1.50   # IP von ProxmoxManager, überall gleich
MANAGER_VMID=150          # VMID von ProxmoxManager, überall gleich
```

Dann in derselben Shell unverändert kopieren:

```sh
mkdir -p /root/proxmoxmanager-helper &&
curl -fsSL https://github.com/rickifritti/ProxmoxManager/releases/latest/download/proxmoxmanager-helper.tar.gz | tar -xz -C /root/proxmoxmanager-helper &&
sh /root/proxmoxmanager-helper/install.sh "$HOST_IP" "$MANAGER_IP" "$MANAGER_VMID"
```

**Das kann bis zu 3 Minuten dauern, ohne dass etwas angezeigt wird.** Nicht abbrechen. Fertig ist es, wenn „Der Helfer läuft auf …“ erscheint.

Der Token bleibt erhalten, und an `/etc/proxmoxmanager/env` änderst du nichts. Läuft gerade ein Update, bricht das Skript ab. Starte es dann später noch einmal.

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
| „Der Update-Helfer fehlt“ | Der Host steht nicht in `HELPERS`, oder der Name stimmt nicht |
| „Der Update-Helfer lehnt die App ab“ | Der Token ist falsch, oder ProxmoxManager hat eine andere IP als bei der Installation des Helfers. Bei mehreren Hosts: Alle brauchen denselben Token, siehe Schritt 5.1 |

## Mehr dazu

- [Installation im Detail](docs/installation.md): weitere Einstellungen, eigenes Zertifikat, Entfernen
- [Update-Helfer im Detail](docs/update-helfer.md): was er darf, weitere Hosts, Fehlermeldungen
- [Entwicklung](docs/entwicklung.md): Demo ohne Proxmox, Tests, Stand des Projekts
