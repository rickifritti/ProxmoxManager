# ProxmoxManager

Eine einfache Web-Oberfläche für deinen Proxmox-Cluster zu Hause, für Mac und iPhone:

- **Sehen**, ob alles läuft und was dich braucht
- **Steuern:** Container und VMs starten, herunterfahren, neu starten
- **Updaten:** Container aus den Community Scripts aktualisieren, mit Snapshot oder Backup davor
- **Zeitpläne:** Updates laufen nachts von selbst, das Ergebnis steht morgens auf der Startseite
- **Backups im Blick:** Eine Ampel zeigt pro Dienst, ob und wann das letzte Backup geklappt hat
- **Netzwerk:** Alle Container und VMs nach Netz und VLAN, mit IP-Adresse und Suche

ProxmoxManager läuft in einem eigenen kleinen Container auf Proxmox. Auf Mac und iPhone öffnest du nur die Adresse im Browser, installieren musst du dort nichts.

> **Stand:** frühe Testversion. Installation, Container-Updates mit Snapshot (einzeln und mehrere nacheinander), Zurückrollen, Zeitpläne, die Backup-Ampel und die Netzwerk-Seite laufen auf einem echten Proxmox. Das automatische Löschen alter Update-Snapshots ist dort noch nicht erprobt. Probiere Updates zuerst an unwichtigen Containern.

## So sieht es aus

Alle Bilder stammen aus dem Demo-Modus mit erfundenen Beispieldaten. Die Leiste „Demo“ ganz oben gibt es im echten Betrieb nicht.

**Übersicht:** Oben steht sofort, ob alles läuft oder was dich braucht.

![Übersicht mit vier Problemen und den Karten der Dienste](docs/bilder/uebersicht.png)

**Dunkel, mit etwas Proxmox-Orange:** folgt dem Gerät oder lässt sich unter „Einstellungen“ fest wählen.

![Übersicht im dunklen Design](docs/bilder/uebersicht-dunkel.png)

| Ein Dienst im Detail | Mehrere Container updaten |
|---|---|
| ![Seite von Jellyfin mit Zustand, Knöpfen und Update](docs/bilder/dienst.png) | ![Update-Seite mit ausgewählten Containern](docs/bilder/updates.png) |

**Zeitpläne:** Updates täglich, wöchentlich oder monatlich von selbst laufen lassen, siehe [Updates nach Zeitplan](#updates-nach-zeitplan).

<img src="docs/bilder/zeitplaene.png" width="560" alt="Seite Zeitpläne mit einem täglichen und einem wöchentlichen Plan">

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
| [4. Update-Helfer einrichten](#4-update-helfer-einrichten) | Proxmox-Hosts und Container | Nur für Container-Updates und Logs |

**Einen API-Key musst du nirgends eintragen.** Den legt die Installation selbst an, siehe [API-Key](#api-key).

Du brauchst Proxmox VE 9 und einen Host mit Internet.

**Mehrere Hosts?**

- **Im selben Cluster:** Du installierst ProxmoxManager nur **einmal**, auf einem beliebigen Host. Die anderen Hosts findet er selbst. Nur der Update-Helfer aus Schritt 4 muss auf jeden Host.
- **Einzelne Hosts ohne Cluster:** Ein ProxmoxManager kann sie nicht gemeinsam verwalten. Installiere ihn dann auf jedem Host einzeln.

## 1. Installieren

In Proxmox einen Host anklicken, „Shell“ öffnen und als root ausführen. Im Cluster nur auf **einem** Host, egal auf welchem:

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

Nur nötig, wenn du Container aus ProxmoxManager heraus updaten oder ihre Logs sehen willst. Proxmox erlaubt das nicht über den API-Key, deshalb läuft dafür ein kleines Programm auf **jedem** Host, dessen Container du updaten willst.

Die Anleitung zeigt einen Cluster mit zwei Hosts. **Nur ein Host?** Dann lass Schritt 4.2 weg.

**Schreib dir zuerst diese Werte auf:**

| Wert | Beispiel | Wo du ihn findest |
|---|---|---|
| IP von Host 1 | `192.168.1.11` | Host anklicken > „System“ > „Netzwerk“ |
| IP von Host 2 | `192.168.1.12` | genauso bei Host 2 |
| IP von ProxmoxManager | `192.168.1.50` | die Adresse, die du im Browser öffnest |
| VMID von ProxmoxManager | `150` | die Zahl vor `proxmoxmanager` in der Liste links |

### 4.1 Host 1: Helfer installieren

In Proxmox **Host 1** anklicken und „Shell“ öffnen. Zuerst die drei Werte eintragen, jede Zeile mit Enter abschließen:

```sh
HOST_IP=192.168.1.11      # IP von Host 1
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

### 4.2 Host 2: Helfer installieren

Jetzt **Host 2** anklicken und dort „Shell“ öffnen. Hier sind es vier Werte:

```sh
HOST1_IP=192.168.1.11     # IP von Host 1, von dort kommt der Token
HOST_IP=192.168.1.12      # IP von Host 2
MANAGER_IP=192.168.1.50   # IP von ProxmoxManager, wie bei Host 1
MANAGER_VMID=150          # VMID von ProxmoxManager, wie bei Host 1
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

**Noch mehr Hosts?** Schritt 4.2 dort wiederholen. Nur `HOST_IP` ändert sich.

### 4.3 Host 1: Token kopieren

Zurück in die Shell von **Host 1**. Den Token anzeigen und kopieren, er gilt für alle Hosts:

```sh
cat /etc/proxmoxmanager-helper/token; echo
```

### 4.4 Container `proxmoxmanager`: Hosts und Token eintragen

Jetzt den **Container** `proxmoxmanager` anklicken, „Konsole“ öffnen und als `root` anmelden:

```sh
nano /etc/proxmoxmanager/env
```

Ganz unten die Zeilen `# HELPERS=` und `# HELPER_TOKEN=` durch diese zwei ersetzen, ohne `#` am Anfang:

```sh
HELPERS=pve-1=https://192.168.1.11:8010,pve-2=https://192.168.1.12:8010
HELPER_TOKEN=<Token aus 4.3>
```

- `pve-1` und `pve-2`: die Namen der Hosts, genau wie in Proxmox in der Liste links.
- Die IPs: hinter jedem Namen die IP **dieses** Hosts, nicht die von ProxmoxManager. `:8010` bleibt stehen.
- Alle Hosts stehen in **einer** Zeile, durch Komma getrennt. Bei nur einem Host endet sie nach dem ersten `:8010`.

Speichern mit Strg+O und Enter, schließen mit Strg+X. Dann:

```sh
systemctl restart proxmoxmanager
```

### 4.5 Prüfen

In ProxmoxManager steht auf der Seite **jedes** Hosts „Update-Helfer: Verbunden“. Fertig.

**Kommt später ein Host in den Cluster dazu?** Dort Schritt 4.2 ausführen und ihn in 4.4 bei `HELPERS` ergänzen. Häng seine Adresse in derselben Datei auch an `PVE_URLS` an, zum Beispiel `,https://192.168.1.13:8006`. Dann kann ProxmoxManager auch ihn fragen, wenn ein anderer Host ausfällt.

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

`update` sichert vorher die Datenbank. Startet die neue Version nicht, kommt die alte zurück. Meldet es, dass sich der Update-Helfer geändert hat, wiederhole Schritt 4.1 auf jedem Host, bei `HOST_IP` jeweils mit dessen eigener IP. Der Token bleibt dabei erhalten.

## Updates nach Zeitplan

Dafür muss der [Update-Helfer](#4-update-helfer-einrichten) laufen. In ProxmoxManager „Updates“ > „Zeitpläne“ > „Neuer Zeitplan“ öffnen und wählen, wann und für welche Container er gilt.

- **Nie ohne Sicherung:** Vor jedem Update gibt es einen Snapshot oder ein Backup, auch wenn beim Dienst „Nichts“ eingestellt ist.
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
| „Der Update-Helfer lehnt die App ab“ | Der Token ist falsch, oder ProxmoxManager hat eine andere IP als bei der Installation des Helfers. Bei mehreren Hosts: Alle brauchen denselben Token, siehe Schritt 4.2 |

## Mehr dazu

- [Installation im Detail](docs/installation.md): weitere Einstellungen, eigenes Zertifikat, Entfernen
- [Update-Helfer im Detail](docs/update-helfer.md): was er darf, weitere Hosts, Fehlermeldungen
- [Entwicklung](docs/entwicklung.md): Demo ohne Proxmox, Tests, Stand des Projekts
