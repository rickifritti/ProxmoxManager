# Update Agent

Die Proxmox-API kann keine Befehle in Containern ausführen. Das übernimmt der Agent, ein kleines Programm auf jedem Proxmox-Host. Ohne ihn funktioniert die App weiter, nur Updates und die Logs der Container fehlen.

Der Agent läuft als root. Deshalb ist er eng begrenzt:

- Er kennt nur vier Aufträge: „App im Container aktualisieren“, „Pakete des Systems im Container aktualisieren“ (Debian und Ubuntu), „auf den Snapshot eines eigenen Updates zurückrollen“ und „den Snapshot eines eigenen Updates löschen“. Beliebige Befehle nimmt er nicht an.
- Er liest auf Anfrage die letzten 200 Log-Zeilen eines laufenden Containers, mit einem festen Befehl. In Logs können vertrauliche Angaben stehen. Die App zeigt sie nur nach dem Login und speichert sie nicht.
- Er prüft, welche Pakete auf dem Host warten, und lädt dafür die Paketlisten neu. Installieren kann er auf dem Host nichts.
- Er listet auf, von welchen Containern und VMs es Backup-Dateien gibt und von wann. Er öffnet sie nicht.
- Er antwortet nur der IP der App, nur mit Token und nur über TLS. Eine eigene Firewall-Regel sperrt alle anderen aus.
- Den Container der App verändert er nie.
- Er löscht nur Snapshots, die er selbst vor einem Update angelegt hat. Manuell angelegte Snapshots und Backups löscht er nie.

Dasselbe steht auch in der App: „Einstellungen“ > „Update Agent“ > „Was darf der Agent?“. Dort siehst du auch die Befehle und welche Rechte der API-Schlüssel der App in Proxmox hat.

## In der App einrichten

Unter „Einstellungen“ > „Update Agent“ steht jeder Host deines Clusters mit den fertigen Befehlen. Deine IPs sind schon eingetragen.

<img src="bilder/anleitungen/de/update-agent.webp" width="640" alt="Seite Update Agent mit einem aktuellen Host und dem Befehl für einen veralteten">

| Beim Host steht | Was zu tun ist |
|---|---|
| Aktuell | nichts |
| Update nötig | den Befehl in die Shell dieses Hosts einfügen |
| Nicht eingerichtet | die Befehle nacheinander einfügen. Darüber steht, ob in die Shell des Hosts oder in die Konsole des Containers |
| Problem | den Grund lesen. Darunter steht der Befehl zum Neuinstallieren |
| Host ist offline | den Host einschalten |

- **Pro Host zwei Befehle:** Der erste installiert den Agent und zeigt am Ende den Token dieses Hosts. Der zweite fragt nach ihm und trägt den Host in Undryx Server ein. Die Reihenfolge der Hosts spielt keine Rolle.
- **Neuer Host im Cluster:** Er erscheint automatisch. Hosts außerhalb des Clusters kennt die App nicht.
- **Dauer:** Das Installieren kann bis zu 3 Minuten dauern, ohne dass etwas angezeigt wird. Abgeschlossen ist es mit der Meldung „Update Agent OK“.

**Token:** Jeder Host hat seinen eigenen. Bis v1.2.1 hatten alle Hosts denselben, das funktioniert weiter. Umstellen kannst du auf derselben Seite unter „Eigenen Token einrichten“, jederzeit und für jeden Host einzeln. Hat jemand einen Token gesehen, wähle dort „Token erneuern“.

Danach am besten [mit einem Testcontainer ausprobieren](#3-mit-einem-testcontainer-ausprobieren).

## Von Hand einrichten

Die Schritte 1 bis 4 zeigen denselben Weg ohne die Seite in der App. Mit einem Host brauchst du nur die Schritte 1 bis 3, weitere Hosts kommen in [Schritt 4](#4-optional-weitere-hosts-im-cluster) dazu.

**Notiere dir zuerst diese Werte:**

| Wert | Beispiel | Wo du ihn findest |
|---|---|---|
| Name des Hosts | `pve-1` | in Proxmox in der Liste links |
| IP des Hosts | `192.168.1.11` | Host anklicken > „System“ > „Netzwerk“ |
| IP von Undryx Server | `192.168.1.50` | die Adresse, die du im Browser öffnest |
| VMID von Undryx Server | `150` | die Zahl bei `undryx-server` in der Liste links |

## 1. Host: Agent installieren

In Proxmox den **Host** anklicken und „Shell“ öffnen. Zuerst deine drei Werte eintragen, jede Zeile mit Enter abschließen:

```sh
HOST_IP=192.168.1.11      # IP des Hosts
MANAGER_IP=192.168.1.50   # IP von Undryx Server
MANAGER_VMID=150          # VMID von Undryx Server
```

Dann in derselben Shell unverändert kopieren:

```sh
mkdir -p /root/proxmoxmanager-helper &&
(cd /root/proxmoxmanager-helper &&
curl -fsSL --fail-early -O https://github.com/rickifritti/undryx-server/releases/latest/download/proxmoxmanager-helper.tar.gz -O https://github.com/rickifritti/undryx-server/releases/latest/download/SHA256SUMS -O https://github.com/rickifritti/undryx-server/releases/latest/download/SHA256SUMS.sig &&
echo MCowBQYDK2VwAyEA0asDZVonzgz53oC5wrycMiyUhSIq04I/77zT8Puj6oU= | base64 -d > release-key.der &&
openssl pkeyutl -verify -pubin -keyform DER -inkey release-key.der -rawin -in SHA256SUMS -sigfile SHA256SUMS.sig &&
grep ' proxmoxmanager-helper.tar.gz$' SHA256SUMS > proxmoxmanager-helper.tar.gz.sha256 &&
sha256sum -c proxmoxmanager-helper.tar.gz.sha256 &&
tar -xzf proxmoxmanager-helper.tar.gz) &&
sh /root/proxmoxmanager-helper/install.sh "$HOST_IP" "$MANAGER_IP" "$MANAGER_VMID"
```

Die Installation war erfolgreich, wenn „Update Agent OK“ erscheint. Vorher prüft der Befehl, ob das Paket wirklich von Undryx Server kommt:

| Meldung | Bedeutung |
|---|---|
| `Signature Verified Successfully` | Die Signatur stimmt |
| `Signature Verification Failure` | Die Signatur stimmt nicht. Es wurde nichts installiert |
| `FAILED` | Das Paket ist beschädigt oder verändert. Es wurde nichts installiert |

Versuche es bei einem Fehler noch einmal. Bleibt er bestehen, installiere nichts und melde es auf [GitHub](https://github.com/rickifritti/undryx-server/issues). Die lange Zeichenfolge hinter `echo` ist der öffentliche Schlüssel. Er muss derselbe sein wie im Befehl, den dir die App unter „Einstellungen“ > „Update Agent“ zeigt.

Ohne Release ist die Installation auch vom MacBook aus möglich: `helper/build.sh` legt dieselben Dateien in `helper/dist` ab. Kopiere sie auf den Host nach `/root/proxmoxmanager-helper` und starte dort nur `install.sh`.

Das Skript prüft die Angaben und richtet dann Folgendes ein:

| Was | Wo |
|---|---|
| Programm | `/usr/local/sbin/proxmoxmanager-helper` |
| Einstellungen, Token und Firewall-Regel | `/etc/proxmoxmanager-helper/` |
| Dienst, der mit dem Host startet | `/etc/systemd/system/proxmoxmanager-helper.service` |
| Stand und Protokolle der Aufträge | `/var/lib/proxmoxmanager-helper/` |

Die Firewall-Regel betrifft nur Port 8010. Ist auf dem Host zusätzlich die Proxmox-Firewall eingeschaltet, muss sie Port 8010 für die IP der App erlauben.

Als Zertifikat nutzt der Agent das des Hosts (`/etc/pve/local/pve-ssl.pem`). Die App kennt die passende CA schon.

## 2. App verbinden

In der Shell des **Hosts** den Token anzeigen und kopieren:

```sh
cat /etc/proxmoxmanager-helper/token; echo
```

Jetzt den **Container** `undryx-server` anklicken, „Konsole“ öffnen und als `root` anmelden. Der Befehl braucht den Namen und die IP **des Hosts**, nicht die von Undryx Server:

```sh
undryx-agent pve-1 192.168.1.11
```

Er fragt nach dem Token. Füge ihn ein und drücke Enter. Der Befehl trägt den Host in `/etc/proxmoxmanager/env` ein und startet die App neu.

Auf der Seite des Hosts steht jetzt „Update Agent: Verbunden“.

Für den Versionsvergleich fragt die App dort nach dem neuesten Stand, wo auch das Update herkommt. Meistens ist das GitHub, bei manchen Apps GitLab, Codeberg, npm, PyPI oder die Website des Herstellers, zum Beispiel bei n8n, ESPHome und Odoo. Der App-Container braucht dafür Internet. Übertragen werden nur die Namen der Projekte, bei einzelnen auch ein Teil der Version. Ist eine App selbst ein Paket des Systems, zum Beispiel Grafana, zählt die Liste der wartenden Pakete, und es wird nichts zusätzlich abgefragt.

## 3. Mit einem Testcontainer ausprobieren

Wähle einen unkritischen Container aus den Community Scripts, keinen, auf den du angewiesen bist.

1. Mit „Snapshot“ aktualisieren und das Protokoll ansehen.
2. Während ein Update läuft, die App neu starten: `systemctl restart proxmoxmanager`. Das Update muss weiterlaufen.
3. „Zurückrollen“ und prüfen, ob die alte Version wieder läuft.

## 4. Optional: Weitere Hosts im Cluster

Nur nötig, wenn dein Cluster mehrere Hosts hat und du auch deren Container aktualisieren oder ihre Logs sehen willst. Die App selbst installierst du **nicht** noch einmal.

Wiederhole für jeden weiteren Host Schritt 1 und 2:

- **In Schritt 1** ändert sich nur `HOST_IP`. Der Host erzeugt dabei seinen eigenen Token.
- **In Schritt 2** verwendest du Name und IP des neuen Hosts, zum Beispiel `undryx-agent pve-2 192.168.1.12`.

**Kam der Host erst nach der Installation von Undryx Server in den Cluster?** Dann ergänze seine Adresse in derselben Datei auch bei `PVE_URLS`, zum Beispiel `,https://192.168.1.13:8006`. So kann Undryx Server auch ihn fragen, wenn ein anderer Host ausfällt.

## Update Agent aktualisieren

Nötig, wenn auf der Startseite „Update Agent aktualisieren“ steht. Den fertigen Befehl für jeden Host findest du unter „Einstellungen“ > „Update Agent“.

So aktualisierst du ihn manuell. Führe die Befehle auf **jedem** Host mit Update Agent einzeln aus.

In Proxmox den **Host** anklicken und „Shell“ öffnen. Zuerst deine drei Werte eintragen, jede Zeile mit Enter abschließen:

```sh
HOST_IP=192.168.1.11      # IP DIESES Hosts, auf jedem Host anders
MANAGER_IP=192.168.1.50   # IP von Undryx Server, überall gleich
MANAGER_VMID=150          # VMID von Undryx Server, überall gleich
```

Dann in derselben Shell unverändert kopieren:

```sh
mkdir -p /root/proxmoxmanager-helper &&
(cd /root/proxmoxmanager-helper &&
curl -fsSL --fail-early -O https://github.com/rickifritti/undryx-server/releases/latest/download/proxmoxmanager-helper.tar.gz -O https://github.com/rickifritti/undryx-server/releases/latest/download/SHA256SUMS -O https://github.com/rickifritti/undryx-server/releases/latest/download/SHA256SUMS.sig &&
echo MCowBQYDK2VwAyEA0asDZVonzgz53oC5wrycMiyUhSIq04I/77zT8Puj6oU= | base64 -d > release-key.der &&
openssl pkeyutl -verify -pubin -keyform DER -inkey release-key.der -rawin -in SHA256SUMS -sigfile SHA256SUMS.sig &&
grep ' proxmoxmanager-helper.tar.gz$' SHA256SUMS > proxmoxmanager-helper.tar.gz.sha256 &&
sha256sum -c proxmoxmanager-helper.tar.gz.sha256 &&
tar -xzf proxmoxmanager-helper.tar.gz) &&
sh /root/proxmoxmanager-helper/install.sh "$HOST_IP" "$MANAGER_IP" "$MANAGER_VMID"
```

**Das kann bis zu 3 Minuten dauern, ohne dass etwas angezeigt wird.** Brich den Befehl nicht ab. Er ist fertig, wenn „Update Agent OK“ erscheint.

Der Token bleibt erhalten, und an `/etc/proxmoxmanager/env` änderst du nichts. Läuft gerade ein Update, bricht das Skript ab. Starte es dann später noch einmal.

## Gut zu wissen

- **Alte Snapshots löscht die App automatisch**, nach 7 Tagen (einstellbar) oder sobald es für den Container einen neueren gibt. Wird der Agent mitten in einer Sicherung beendet, kann ein `vor-update-…` übrig bleiben, den er nicht kennt. Lösche ihn in Proxmox manuell.
- **App und Agent müssen zueinander passen.** Die App vergleicht die Prüfsumme des laufenden Agents mit der aus ihrem eigenen Release. Weicht sie ab, [aktualisiere ihn](#update-agent-aktualisieren) auf diesem Host.
- **OS-Updates:** Damit die App zeigen kann, was wartet, lädt der Agent in jedem laufenden Container mit Debian oder Ubuntu höchstens alle 6 Stunden die Paketlisten neu (`apt-get update`). Installiert wird dabei nichts. Beim Update selbst bleiben Einstellungen, die du geändert hast, erhalten.
- **Backups** legt der Agent zusätzlich an. Ältere löscht er dabei nicht.
- **Ein Neustart des Agents** bricht ein laufendes Update ab. Es gilt dann als „unterbrochen“ und startet nicht automatisch neu. Läuft es im Container noch weiter, nimmt der Agent so lange kein neues Update für ihn an.

## „Der Update-Befehl ist veraltet“

Ältere Container holen ihr Update von `git.community-scripts.org`. Diese Adresse ist abgeschaltet: Das Update würde nichts bewirken und trotzdem „fertig“ melden. Deshalb startet der Agent es nicht. So lässt sich der Befehl reparieren, hier für Container 101:

```sh
# Host: ersetzt nur die Adresse in /usr/bin/update. Das Original bleibt als update.alt liegen.
pct exec 101 -- cp /usr/bin/update /usr/bin/update.alt
pct exec 101 -- sed -i \
  -e 's|https://git[.]community-scripts[.]org/|https://raw.githubusercontent.com/|g' \
  -e 's|/raw/branch/|/|g' -e 's|/raw/tag/|/|g' -e 's|/raw/commit/|/|g' \
  /usr/bin/update
```

## Fehlerbehebung

`journalctl -u proxmoxmanager-helper -n 50` zeigt auf dem Host das Log.

| Meldung in der App | Ursache |
|---|---|
| Der Update Agent ist zu alt | [Aktualisiere ihn](#update-agent-aktualisieren) auf diesem Host |
| Eine Paketquelle braucht deine Zustimmung | [So stimmst du zu](updates.md#eine-paketquelle-braucht-deine-zustimmung) |
| Eine Paketquelle war nicht abrufbar | Die Meldung nennt die Quelle, der Grund steht im Protokoll |
| Nicht alle Paketquellen haben geantwortet | Das Protokoll nennt die Quelle nicht. In der Konsole des Containers zeigt `apt update`, welche es ist |
| Der Update Agent fehlt | [Richte ihn ein](#in-der-app-einrichten). Von Hand eingerichtet: Der Host steht nicht in `HELPERS`, oder der Name stimmt nicht |
| Der Update Agent antwortet nicht | Dienst läuft nicht, falsche IP, oder eine Firewall blockiert Port 8010 |
| Das Zertifikat des Agents ist nicht vertrauenswürdig | Der Host nutzt eine andere CA. Dann `HELPER_CA_FILE` setzen. Die Datei muss unter `/etc/proxmoxmanager` liegen, mehr darf die App dort nicht lesen |
| Der Update Agent lehnt die App ab | Die Tokens stimmen nicht überein, zum Beispiel weil der Agent entfernt und neu installiert wurde. Die passenden Befehle zeigt „Einstellungen“ > „Update Agent“. Oder die App hat eine andere IP als `APP_IP` |

## Entfernen

In der Shell des Hosts:

```sh
systemctl disable --now proxmoxmanager-helper
nft delete table inet proxmoxmanager_helper
rm -r /etc/proxmoxmanager-helper /var/lib/proxmoxmanager-helper /etc/systemd/system/proxmoxmanager-helper.service /usr/local/sbin/proxmoxmanager-helper
systemctl daemon-reload
```

Willst du den Agent danach wieder installieren, warte, bis der Host in der App als „Problem“ steht, und kopiere erst dann die Befehle. Der Agent erzeugt dann einen neuen Token, den du wie beim ersten Mal einträgst.
