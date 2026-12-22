# Update-Helfer einrichten

Die Proxmox-API kann keine Befehle in Containern ausführen. Das übernimmt der Helfer, ein kleines Programm auf jedem Proxmox-Host. Ohne ihn funktioniert die App weiter, nur Updates und die Logs der Container fehlen.

Der Helfer läuft als root. Deshalb ist er eng begrenzt:

- Er kennt nur drei Aufträge: „Container aktualisieren“, „auf den Snapshot eines eigenen Updates zurückrollen“ und „den Snapshot eines eigenen Updates löschen“. Freie Befehle gibt es nicht.
- Er liest auf Anfrage die letzten 200 Log-Zeilen eines laufenden Containers, mit einem festen Befehl. In Logs können vertrauliche Angaben stehen. Die App zeigt sie nur nach dem Login und speichert sie nicht.
- Er antwortet nur der IP der App, nur mit Token und nur über TLS. Eine eigene Firewall-Regel sperrt alle anderen aus.
- Den Container der App fasst er nie an.
- Er löscht nur Snapshots, die er selbst vor einem Update angelegt hat. Snapshots von Hand und Backups fasst er nie an.

In den Beispielen hat der Host die Adresse `192.168.1.11`, die App `192.168.1.50` und ihr Container die VMID `150`.

## 1. Auf den ersten Host bringen

Auf dem Proxmox-Host als root:

```sh
mkdir -p /root/proxmoxmanager-helper
curl -fsSL https://github.com/rickifritti/ProxmoxManager/releases/latest/download/proxmoxmanager-helper.tar.gz | tar -xz -C /root/proxmoxmanager-helper
```

Ohne Release geht es auch vom MacBook: `helper/build.sh` legt dieselben Dateien nach `helper/dist`.

```sh
# Host: IP dieses Hosts, IP der App, VMID der App
sh /root/proxmoxmanager-helper/install.sh 192.168.1.11 192.168.1.50 150
```

Das Skript prüft die Angaben und macht dann Folgendes:

| Was | Wo |
|---|---|
| Programm | `/usr/local/sbin/proxmoxmanager-helper` |
| Einstellungen, Token und Firewall-Regel | `/etc/proxmoxmanager-helper/` |
| Dienst, der mit dem Host startet | `/etc/systemd/system/proxmoxmanager-helper.service` |
| Stand und Protokolle der Aufträge | `/var/lib/proxmoxmanager-helper/` |

Die Firewall-Regel betrifft nur Port 8010. Ist auf dem Host zusätzlich die Proxmox-Firewall eingeschaltet, muss sie Port 8010 für die IP der App erlauben.

Als Zertifikat nutzt der Helfer das des Hosts (`/etc/pve/local/pve-ssl.pem`). Die App kennt die passende CA schon.

## 2. Weitere Hosts

Alle Hosts brauchen denselben Token. Lade auf jedem weiteren Host zuerst das Paket wie in Schritt 1. Hole dann den Token vom ersten Host dazu, bevor du das Skript mit der IP **dieses** Hosts startest:

```sh
# Weiterer Host
scp root@192.168.1.11:/etc/proxmoxmanager-helper/token /root/proxmoxmanager-helper/token
sh /root/proxmoxmanager-helper/install.sh 192.168.1.12 192.168.1.50 150
rm /root/proxmoxmanager-helper/token
```

## 3. App verbinden

Im App-Container in `/etc/proxmoxmanager/env` ergänzen. Die Namen sind die der Hosts in Proxmox:

```sh
HELPERS=pve-1=https://192.168.1.11:8010,pve-2=https://192.168.1.12:8010
HELPER_TOKEN=<Inhalt von /etc/proxmoxmanager-helper/token>
```

Dann `systemctl restart proxmoxmanager`. Auf der Seite jedes Hosts steht jetzt „Update-Helfer: Verbunden“.

Für den Versionsvergleich fragt die App GitHub nach dem neuesten Stand. Der App-Container braucht dafür Internet. Übertragen werden nur die Namen der Projekte.

## 4. Mit einem Testcontainer ausprobieren

Nimm einen unwichtigen Container aus den Community Scripts, nicht gleich einen, den du brauchst.

1. Mit „Snapshot“ aktualisieren und das Protokoll ansehen.
2. Während ein Update läuft, die App neu starten: `systemctl restart proxmoxmanager`. Das Update muss weiterlaufen.
3. „Zurückrollen“ und prüfen, ob die alte Version wieder da ist.

## Gut zu wissen

- **Alte Snapshots löscht die App von selbst**, nach 7 Tagen (einstellbar) oder sobald es für den Container einen neueren gibt. Wird der Helfer mitten in einer Sicherung beendet, kann ein `vor-update-…` übrig bleiben, den er nicht kennt. Den in Proxmox von Hand löschen.
- **App und Helfer brauchen denselben Stand.** Nach einem Update der App auch den Helfer auf jedem Host neu installieren.
- **Backups** legt der Helfer zusätzlich an. Ältere löscht er dabei nicht.
- **Neu installieren:** Schritt 1 auf jedem Host wiederholen, der Token bleibt dabei erhalten. Läuft gerade ein Update, wartet das Skript nicht, sondern bricht ab.
- **Ein Neustart des Helfers** bricht ein laufendes Update ab. Es gilt dann als „unterbrochen“ und startet nicht von selbst neu.

## „Der Update-Befehl ist veraltet“

Ältere Container holen ihr Update von `git.community-scripts.org`. Diese Adresse ist abgeschaltet: Das Update täte nichts und würde trotzdem „fertig“ melden. Deshalb startet der Helfer es nicht. So lässt sich der Befehl reparieren, hier für Container 101:

```sh
# Host: ersetzt nur die Adresse in /usr/bin/update. Das Original bleibt als update.alt liegen.
pct exec 101 -- cp /usr/bin/update /usr/bin/update.alt
pct exec 101 -- sed -i \
  -e 's|https://git[.]community-scripts[.]org/|https://raw.githubusercontent.com/|g' \
  -e 's|/raw/branch/|/|g' -e 's|/raw/tag/|/|g' -e 's|/raw/commit/|/|g' \
  /usr/bin/update
```

## Wenn etwas nicht klappt

`journalctl -u proxmoxmanager-helper -n 50` zeigt auf dem Host das Log.

| Meldung in der App | Ursache |
|---|---|
| Der Update-Helfer fehlt | Der Host steht nicht in `HELPERS` |
| Der Update-Helfer antwortet nicht | Dienst läuft nicht, falsche IP, oder eine Firewall blockt Port 8010 |
| Das Zertifikat des Helfers ist nicht vertrauenswürdig | Der Host nutzt eine andere CA. Dann `HELPER_CA_FILE` setzen |
| Der Update-Helfer lehnt die App ab | Token verschieden, oder die App hat eine andere IP als `APP_IP` |

## Entfernen

```sh
systemctl disable --now proxmoxmanager-helper
nft delete table inet proxmoxmanager_helper
rm -r /etc/proxmoxmanager-helper /var/lib/proxmoxmanager-helper /etc/systemd/system/proxmoxmanager-helper.service /usr/local/sbin/proxmoxmanager-helper
systemctl daemon-reload
```
