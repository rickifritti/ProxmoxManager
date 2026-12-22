# Update-Helfer einrichten

Die Proxmox-API kann keine Befehle in Containern ausführen. Das übernimmt der Helfer, ein kleines Programm auf jedem Proxmox-Host. Ohne ihn funktioniert die App weiter, nur Updates und die Logs der Container fehlen.

Der Helfer läuft als root. Deshalb ist er eng begrenzt:

- Er kennt nur drei Aufträge: „Container aktualisieren“, „auf den Snapshot eines eigenen Updates zurückrollen“ und „den Snapshot eines eigenen Updates löschen“. Freie Befehle gibt es nicht.
- Er liest auf Anfrage die letzten 200 Log-Zeilen eines laufenden Containers, mit einem festen Befehl. In Logs können vertrauliche Angaben stehen. Die App zeigt sie nur nach dem Login und speichert sie nicht.
- Er antwortet nur der IP der App, nur mit Token und nur über TLS. Eine eigene Firewall-Regel sperrt alle anderen aus.
- Den Container der App fasst er nie an.
- Er löscht nur Snapshots, die er selbst vor einem Update angelegt hat. Snapshots von Hand und Backups fasst er nie an.

In den Beispielen hat der Host die Adresse `192.168.1.11`, die App `192.168.1.50` und ihr Container die VMID `150`.

## 1. Bauen (MacBook)

```sh
cd helper
./build.sh
```

Das legt alles nach `helper/dist`. Die Hosts brauchen dafür nichts Zusätzliches.

## 2. Auf den ersten Host bringen

```sh
# MacBook
ssh root@192.168.1.11 mkdir -p /root/heimnetz-helper
scp dist/* root@192.168.1.11:/root/heimnetz-helper/
```

```sh
# Host: IP dieses Hosts, IP der App, VMID der App
sh /root/heimnetz-helper/install.sh 192.168.1.11 192.168.1.50 150
```

Das Skript prüft die Angaben und macht dann Folgendes:

| Was | Wo |
|---|---|
| Programm | `/usr/local/sbin/heimnetz-helper` |
| Einstellungen, Token und Firewall-Regel | `/etc/heimnetz-helper/` |
| Dienst, der mit dem Host startet | `/etc/systemd/system/heimnetz-helper.service` |
| Stand und Protokolle der Aufträge | `/var/lib/heimnetz-helper/` |

Die Firewall-Regel betrifft nur Port 8010. Ist auf dem Host zusätzlich die Proxmox-Firewall eingeschaltet, muss sie Port 8010 für die IP der App erlauben.

Als Zertifikat nutzt der Helfer das des Hosts (`/etc/pve/local/pve-ssl.pem`). Die App kennt die passende CA schon.

## 3. Weitere Hosts

Alle Hosts brauchen denselben Token. Hole ihn einmal vom ersten Host, dann bringt `scp dist/*` ihn auf die anderen mit:

```sh
# MacBook, im Ordner helper
scp root@192.168.1.11:/etc/heimnetz-helper/token dist/token
```

Danach Schritt 2 für jeden Host mit seiner eigenen IP wiederholen. Zum Schluss den Token vom MacBook und aus den Kopierordnern löschen:

```sh
rm dist/token                             # MacBook
rm -f /root/heimnetz-helper/token         # auf jedem weiteren Host
```

## 4. App verbinden

Im App-Container in `/etc/heimnetz/env` ergänzen. Die Namen sind die der Hosts in Proxmox:

```sh
HELPERS=pve-1=https://192.168.1.11:8010,pve-2=https://192.168.1.12:8010
HELPER_TOKEN=<Inhalt von /etc/heimnetz-helper/token>
```

Dann `systemctl restart heimnetz`. Auf der Seite jedes Hosts steht jetzt „Update-Helfer: Verbunden“.

Für den Versionsvergleich fragt die App GitHub nach dem neuesten Stand. Der App-Container braucht dafür Internet. Übertragen werden nur die Namen der Projekte.

## 5. Mit einem Testcontainer ausprobieren

Nimm einen unwichtigen Container aus den Community Scripts, nicht gleich einen, den du brauchst.

1. Mit „Snapshot“ aktualisieren und das Protokoll ansehen.
2. Während ein Update läuft, die App neu starten: `systemctl restart heimnetz`. Das Update muss weiterlaufen.
3. „Zurückrollen“ und prüfen, ob die alte Version wieder da ist.

## Gut zu wissen

- **Alte Snapshots löscht die App von selbst**, nach 7 Tagen (einstellbar) oder sobald es für den Container einen neueren gibt. Wird der Helfer mitten in einer Sicherung beendet, kann ein `vor-update-…` übrig bleiben, den er nicht kennt. Den in Proxmox von Hand löschen.
- **App und Helfer brauchen denselben Stand.** Nach einem Update der App auch den Helfer auf jedem Host neu installieren.
- **Backups** legt der Helfer zusätzlich an. Ältere löscht er dabei nicht.
- **Neu installieren:** Schritt 1 und 2 wiederholen. Läuft gerade ein Update, wartet das Skript nicht, sondern bricht ab.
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

`journalctl -u heimnetz-helper -n 50` zeigt auf dem Host das Log.

| Meldung in der App | Ursache |
|---|---|
| Der Update-Helfer fehlt | Der Host steht nicht in `HELPERS` |
| Der Update-Helfer antwortet nicht | Dienst läuft nicht, falsche IP, oder eine Firewall blockt Port 8010 |
| Das Zertifikat des Helfers ist nicht vertrauenswürdig | Der Host nutzt eine andere CA. Dann `HELPER_CA_FILE` setzen |
| Der Update-Helfer lehnt die App ab | Token verschieden, oder die App hat eine andere IP als `APP_IP` |

## Entfernen

```sh
systemctl disable --now heimnetz-helper
nft delete table inet heimnetz_helper
rm -r /etc/heimnetz-helper /var/lib/heimnetz-helper /etc/systemd/system/heimnetz-helper.service /usr/local/sbin/heimnetz-helper
systemctl daemon-reload
```
