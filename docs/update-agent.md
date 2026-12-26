# Update Agent

Die Proxmox-API kann keine Befehle in Containern ausführen. Das übernimmt der Agent, ein kleines Programm auf jedem Proxmox-Host. Ohne ihn funktioniert die App weiter, nur Updates und die Logs der Container fehlen.

Der Agent läuft als root. Deshalb ist er eng begrenzt:

- Er kennt nur vier Aufträge: „App im Container aktualisieren“, „Pakete des Systems im Container aktualisieren“ (Debian und Ubuntu), „auf den Snapshot eines eigenen Updates zurückrollen“ und „den Snapshot eines eigenen Updates löschen“. Freie Befehle gibt es nicht.
- Er liest auf Anfrage die letzten 200 Log-Zeilen eines laufenden Containers, mit einem festen Befehl. In Logs können vertrauliche Angaben stehen. Die App zeigt sie nur nach dem Login und speichert sie nicht.
- Er schaut nach, welche Pakete auf dem Host warten, und lädt dafür die Paketlisten neu. Installieren kann er auf dem Host nichts.
- Er antwortet nur der IP der App, nur mit Token und nur über TLS. Eine eigene Firewall-Regel sperrt alle anderen aus.
- Den Container der App fasst er nie an.
- Er löscht nur Snapshots, die er selbst vor einem Update angelegt hat. Snapshots von Hand und Backups fasst er nie an.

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

- **Erster Host:** drei Befehle. Er erzeugt den Token, den danach alle Hosts nutzen.
- **Jeder weitere Host:** zwei Befehle. Den Token holt der erste davon selbst von einem Host, dessen Agent läuft.
- **Neuer Host im Cluster:** Er erscheint von selbst. Hosts außerhalb des Clusters kennt die App nicht.
- **Dauer:** Das Installieren kann bis zu 3 Minuten dauern, ohne dass etwas angezeigt wird. Fertig ist es bei „Update Agent OK“.

**Token anzeigen:** Der Knopf auf derselben Seite zeigt ihn nach Eingabe deines Passworts für 30 Sekunden. Du brauchst ihn nur, wenn ein Befehl danach fragt.

Danach am besten [mit einem Testcontainer ausprobieren](#3-mit-einem-testcontainer-ausprobieren).

## Von Hand einrichten

Die Schritte 1 bis 4 zeigen denselben Weg ohne die Seite in der App. Mit einem Host brauchst du nur die Schritte 1 bis 3, weitere Hosts kommen in [Schritt 4](#4-optional-weitere-hosts-im-cluster) dazu.

**Schreib dir zuerst diese Werte auf:**

| Wert | Beispiel | Wo du ihn findest |
|---|---|---|
| Name des Hosts | `pve-1` | in Proxmox in der Liste links |
| IP des Hosts | `192.168.1.11` | Host anklicken > „System“ > „Netzwerk“ |
| IP von ProxmoxManager | `192.168.1.50` | die Adresse, die du im Browser öffnest |
| VMID von ProxmoxManager | `150` | die Zahl bei `proxmoxmanager` in der Liste links |

## 1. Host: Agent installieren

In Proxmox den **Host** anklicken und „Shell“ öffnen. Zuerst deine drei Werte eintragen, jede Zeile mit Enter abschließen:

```sh
HOST_IP=192.168.1.11      # IP des Hosts
MANAGER_IP=192.168.1.50   # IP von ProxmoxManager
MANAGER_VMID=150          # VMID von ProxmoxManager
```

Dann in derselben Shell unverändert kopieren:

```sh
mkdir -p /root/proxmoxmanager-helper &&
(cd /root/proxmoxmanager-helper &&
curl -fsSL --fail-early -O https://github.com/rickifritti/ProxmoxManager/releases/latest/download/proxmoxmanager-helper.tar.gz -O https://github.com/rickifritti/ProxmoxManager/releases/latest/download/proxmoxmanager-helper.tar.gz.sha256 &&
sha256sum -c proxmoxmanager-helper.tar.gz.sha256 &&
tar -xzf proxmoxmanager-helper.tar.gz) &&
sh /root/proxmoxmanager-helper/install.sh "$HOST_IP" "$MANAGER_IP" "$MANAGER_VMID"
```

Es hat geklappt, wenn „Update Agent OK“ erscheint. Steht dort `FAILED`, stimmt die Prüfsumme nicht, und es wurde nichts installiert. Versuche es dann noch einmal.

Ohne Release geht es auch vom MacBook: `helper/build.sh` legt dieselben Dateien nach `helper/dist`. Kopiere sie auf den Host nach `/root/proxmoxmanager-helper` und starte dort nur `install.sh`.

Das Skript prüft die Angaben und macht dann Folgendes:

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

Jetzt den **Container** `proxmoxmanager` anklicken, „Konsole“ öffnen und als `root` anmelden:

```sh
nano /etc/proxmoxmanager/env
```

Ganz unten die Zeilen `# HELPERS=` und `# HELPER_TOKEN=` durch diese zwei ersetzen, ohne `#` am Anfang:

```sh
HELPERS=pve-1=https://192.168.1.11:8010
HELPER_TOKEN=<der kopierte Token>
```

`pve-1` ist der Name des Hosts, dahinter steht die IP **des Hosts**, nicht die von ProxmoxManager. `:8010` bleibt stehen.

Speichern mit Strg+O und Enter, schließen mit Strg+X. Dann:

```sh
systemctl restart proxmoxmanager
```

Auf der Seite des Hosts steht jetzt „Update Agent: Verbunden“.

Für den Versionsvergleich fragt die App GitHub nach dem neuesten Stand. Bei n8n, Open WebUI, Apache Tika und OpenProject fragt sie dort, wo auch deren Updates herkommen: npm, PyPI, Apache und die Paketquelle von OpenProject. Der App-Container braucht dafür Internet. Übertragen werden nur die Namen der Projekte.

## 3. Mit einem Testcontainer ausprobieren

Nimm einen unwichtigen Container aus den Community Scripts, nicht gleich einen, den du brauchst.

1. Mit „Snapshot“ aktualisieren und das Protokoll ansehen.
2. Während ein Update läuft, die App neu starten: `systemctl restart proxmoxmanager`. Das Update muss weiterlaufen.
3. „Zurückrollen“ und prüfen, ob die alte Version wieder da ist.

## 4. Optional: Weitere Hosts im Cluster

Nur nötig, wenn dein Cluster mehrere Hosts hat und du auch deren Container updaten oder ihre Logs sehen willst. Die App selbst installierst du **nicht** noch einmal.

„Host 1“ ist der Host aus Schritt 1. Das Beispiel richtet Host 2 ein, `pve-2` mit der IP `192.168.1.12`.

### 4.1 Host 2: Agent installieren

In Proxmox **Host 2** anklicken und „Shell“ öffnen. Zuerst deine vier Werte eintragen, jede Zeile mit Enter abschließen:

```sh
HOST1_IP=192.168.1.11     # IP von Host 1, von dort kommt der Token
HOST_IP=192.168.1.12      # IP von Host 2
MANAGER_IP=192.168.1.50   # IP von ProxmoxManager, wie in Schritt 1
MANAGER_VMID=150          # VMID von ProxmoxManager, wie in Schritt 1
```

Dann in derselben Shell unverändert kopieren:

```sh
mkdir -p /root/proxmoxmanager-helper &&
(cd /root/proxmoxmanager-helper &&
curl -fsSL --fail-early -O https://github.com/rickifritti/ProxmoxManager/releases/latest/download/proxmoxmanager-helper.tar.gz -O https://github.com/rickifritti/ProxmoxManager/releases/latest/download/proxmoxmanager-helper.tar.gz.sha256 &&
sha256sum -c proxmoxmanager-helper.tar.gz.sha256 &&
tar -xzf proxmoxmanager-helper.tar.gz) &&
scp "root@$HOST1_IP:/etc/proxmoxmanager-helper/token" /root/proxmoxmanager-helper/token &&
sh /root/proxmoxmanager-helper/install.sh "$HOST_IP" "$MANAGER_IP" "$MANAGER_VMID" &&
rm /root/proxmoxmanager-helper/token
```

Fragt der Befehl „Are you sure you want to continue connecting“, tippe `yes`. Fragt er nach einem Passwort, ist das Root-Passwort von Host 1 gemeint.

### 4.2 Container `proxmoxmanager`: Host 2 ergänzen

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

### 4.3 Prüfen

In ProxmoxManager steht auch auf der Seite von Host 2 „Update Agent: Verbunden“.

### 4.4 Host 3, 4 und so weiter

Für jeden weiteren Host 4.1 bis 4.3 wiederholen:

- **In 4.1** ändert sich nur `HOST_IP`. `HOST1_IP` bleibt immer die IP von Host 1.
- **In 4.2** hängst du den Host wieder hinten an dieselbe Zeile an:

```sh
HELPERS=pve-1=https://192.168.1.11:8010,pve-2=https://192.168.1.12:8010,pve-3=https://192.168.1.13:8010
```

**Kam der Host erst nach der Installation von ProxmoxManager in den Cluster?** Dann häng seine Adresse in derselben Datei auch an `PVE_URLS` an, zum Beispiel `,https://192.168.1.13:8006`. So kann ProxmoxManager auch ihn fragen, wenn ein anderer Host ausfällt.

## Update Agent aktualisieren

Nötig, wenn auf der Startseite „Update Agent aktualisieren“ steht. Den fertigen Befehl für jeden Host findest du unter „Einstellungen“ > „Update Agent“.

Von Hand geht es so. Auf **jedem** Host mit Update Agent einzeln ausführen.

In Proxmox den **Host** anklicken und „Shell“ öffnen. Zuerst deine drei Werte eintragen, jede Zeile mit Enter abschließen:

```sh
HOST_IP=192.168.1.11      # IP DIESES Hosts, auf jedem Host anders
MANAGER_IP=192.168.1.50   # IP von ProxmoxManager, überall gleich
MANAGER_VMID=150          # VMID von ProxmoxManager, überall gleich
```

Dann in derselben Shell unverändert kopieren:

```sh
mkdir -p /root/proxmoxmanager-helper &&
(cd /root/proxmoxmanager-helper &&
curl -fsSL --fail-early -O https://github.com/rickifritti/ProxmoxManager/releases/latest/download/proxmoxmanager-helper.tar.gz -O https://github.com/rickifritti/ProxmoxManager/releases/latest/download/proxmoxmanager-helper.tar.gz.sha256 &&
sha256sum -c proxmoxmanager-helper.tar.gz.sha256 &&
tar -xzf proxmoxmanager-helper.tar.gz) &&
sh /root/proxmoxmanager-helper/install.sh "$HOST_IP" "$MANAGER_IP" "$MANAGER_VMID"
```

**Das kann bis zu 3 Minuten dauern, ohne dass etwas angezeigt wird.** Nicht abbrechen. Fertig ist es, wenn „Update Agent OK“ erscheint.

Der Token bleibt erhalten, und an `/etc/proxmoxmanager/env` änderst du nichts. Läuft gerade ein Update, bricht das Skript ab. Starte es dann später noch einmal.

## Gut zu wissen

- **Alte Snapshots löscht die App von selbst**, nach 7 Tagen (einstellbar) oder sobald es für den Container einen neueren gibt. Wird der Agent mitten in einer Sicherung beendet, kann ein `vor-update-…` übrig bleiben, den er nicht kennt. Den in Proxmox von Hand löschen.
- **App und Agent brauchen denselben Stand.** Die App vergleicht die Prüfsumme des laufenden Agents mit der aus ihrem eigenen Release. Weicht sie ab, [aktualisiere ihn](#update-agent-aktualisieren) auf diesem Host.
- **OS-Updates:** Damit die App zeigen kann, was wartet, lädt der Agent in jedem laufenden Container mit Debian oder Ubuntu höchstens alle 6 Stunden die Paketlisten neu (`apt-get update`). Installiert wird dabei nichts. Beim Update selbst bleiben Einstellungen, die du geändert hast, erhalten.
- **Backups** legt der Agent zusätzlich an. Ältere löscht er dabei nicht.
- **Ein Neustart des Agents** bricht ein laufendes Update ab. Es gilt dann als „unterbrochen“ und startet nicht von selbst neu.

## „Der Update-Befehl ist veraltet“

Ältere Container holen ihr Update von `git.community-scripts.org`. Diese Adresse ist abgeschaltet: Das Update täte nichts und würde trotzdem „fertig“ melden. Deshalb startet der Agent es nicht. So lässt sich der Befehl reparieren, hier für Container 101:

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
| Der Update Agent ist zu alt | [Aktualisiere ihn](#update-agent-aktualisieren) auf diesem Host |
| Nicht alle Paketquellen haben geantwortet | Eine Quelle im Container ist nicht erreichbar oder veraltet. In seiner Konsole zeigt `apt update`, welche |
| Der Update Agent fehlt | [Richte ihn ein](#in-der-app-einrichten). Von Hand eingerichtet: Der Host steht nicht in `HELPERS`, oder der Name stimmt nicht |
| Der Update Agent antwortet nicht | Dienst läuft nicht, falsche IP, oder eine Firewall blockt Port 8010 |
| Das Zertifikat des Agents ist nicht vertrauenswürdig | Der Host nutzt eine andere CA. Dann `HELPER_CA_FILE` setzen |
| Der Update Agent lehnt die App ab | Token verschieden, zum Beispiel weil der Agent entfernt und neu installiert wurde. Den passenden Befehl zeigt „Einstellungen“ > „Update Agent“. Oder die App hat eine andere IP als `APP_IP` |

## Entfernen

In der Shell des Hosts:

```sh
systemctl disable --now proxmoxmanager-helper
nft delete table inet proxmoxmanager_helper
rm -r /etc/proxmoxmanager-helper /var/lib/proxmoxmanager-helper /etc/systemd/system/proxmoxmanager-helper.service /usr/local/sbin/proxmoxmanager-helper
systemctl daemon-reload
```

Willst du den Agent danach wieder installieren, warte, bis der Host in der App als „Problem“ steht, und kopiere erst dann den Befehl. Er sorgt dafür, dass der Host wieder den richtigen Token bekommt.
