# Installation mit echtem Proxmox

Die App läuft in einem eigenen Container (Debian 13, 1 Kern, 1 GB RAM, 8 GB Platte, feste IP). In den Beispielen hat er die Adresse `192.168.1.50`.

## 1. Zugang in Proxmox anlegen

Auf **einem** Host des Clusters als root ausführen. Es gilt dann für alle Hosts.

```sh
# Rolle: alles lesen, Dienste starten und stoppen, sonst nichts
pveum role add Heimnetz --privs "VM.Audit Sys.Audit Datastore.Audit VM.PowerMgmt"

# Eigener Nutzer ohne Passwort und ein Token dazu
pveum user add heimnetz@pve --comment "Heimnetz-App"
pveum user token add heimnetz@pve app --privsep 1

# Der Token darf nur, was Nutzer und Token beide dürfen. Deshalb zwei Zeilen.
pveum acl modify / --users heimnetz@pve --roles Heimnetz
pveum acl modify / --tokens 'heimnetz@pve!app' --roles Heimnetz
```

Der dritte Befehl zeigt den geheimen Wert (`value`) **nur einmal**. Er kommt in Schritt 4 in die Konfiguration.

`VM.PowerMgmt` erlaubt Starten, Herunterfahren, Neustart und Stoppen, aber kein Löschen oder Umbauen. Willst du erst nur zusehen, lass es weg. Nachrüsten geht so:

```sh
pveum role modify Heimnetz --privs "VM.PowerMgmt" --append 1
```

Soll die App auf der Seite eines Hosts auch die Bridges zeigen, braucht sie das Leserecht `SDN.Audit`. Ohne das Recht lässt Proxmox sie weg. Es ist freiwillig:

```sh
pveum role modify Heimnetz --privs "SDN.Audit" --append 1
```

Prüfen, was der Token darf:

```sh
pveum user token permissions heimnetz@pve app
```

## 2. CA des Clusters holen

Die App prüft das Zertifikat von Proxmox. Dafür braucht sie die öffentliche CA des Clusters: `/etc/pve/pve-root-ca.pem`. Nur diese Datei kopieren, nicht den Schlüssel unter `/etc/pve/priv/`.

## 3. Zertifikat für die App erstellen

Auf dem MacBook, mit der IP des App-Containers:

```sh
cd app
scripts/make-cert.sh 192.168.1.50
```

Im Ordner `app/certs` liegen danach vier Dateien. `ca.key` bleibt auf dem MacBook: Wer sie hat, kann sich deinen Geräten gegenüber als beliebige Webseite ausgeben.

`ca.crt` einmal auf jedem Gerät einrichten:

- **Mac:** Datei doppelklicken, in der Schlüsselbundverwaltung „Heimnetz CA“ öffnen und unter „Vertrauen“ auf „Immer vertrauen“ stellen.
- **iPhone:** Datei per AirDrop senden und das Profil in den Einstellungen installieren. Danach unter Allgemein > Info > Zertifikatsvertrauenseinstellungen einschalten.

Das Zertifikat gilt 820 Tage. Zum Erneuern das Skript noch einmal starten und `app.crt` und `app.key` ersetzen. Die Geräte müssen dafür nicht neu eingerichtet werden.

## 4. App in den Container bringen

Im Container muss Node.js 24 unter `/usr/bin/node` liegen, siehe [nodejs.org](https://nodejs.org/en/download).

```sh
# Im Container
adduser --system --group --home /var/lib/heimnetz heimnetz
install -d /opt/heimnetz
install -d -m 750 -g heimnetz /etc/heimnetz
```

```sh
# Auf dem MacBook, im Ordner app
npm install
npm run build
scp -r build src scripts server.js package.json root@192.168.1.50:/opt/heimnetz/
scp certs/app.crt certs/app.key pve-root-ca.pem root@192.168.1.50:/etc/heimnetz/
scp .env.example root@192.168.1.50:/etc/heimnetz/env
scp ../docs/heimnetz.service root@192.168.1.50:/etc/systemd/system/
```

Danach im Container `/etc/heimnetz/env` öffnen und Adressen und Token eintragen. In `PVE_URLS` stehen mehrere Hosts, durch Komma getrennt. Fällt einer aus, fragt die App den nächsten. In `OWN_VMID` gehört die VMID dieses Containers. Damit kann sich die App nicht selbst abschalten.

```sh
# Im Container
chown root:heimnetz /etc/heimnetz/*
chmod 640 /etc/heimnetz/*
systemctl daemon-reload
systemctl enable heimnetz

# Login anlegen, das Passwort braucht mindestens 12 Zeichen
install -d -o heimnetz -g heimnetz -m 700 /var/lib/heimnetz
cd /opt/heimnetz
runuser -u heimnetz -- env DATA_DIR=/var/lib/heimnetz node scripts/set-password.ts

systemctl start heimnetz
```

Die App läuft dann unter <https://192.168.1.50>. Auf dem iPhone in Safari „Teilen“ und „Zum Home-Bildschirm“ wählen.

Damit die App Container aktualisieren kann, fehlt noch der [Update-Helfer](update-helfer.md) auf den Hosts.

## Wenn etwas nicht klappt

`journalctl -u heimnetz -n 50` zeigt das Log.

| Meldung in der App | Ursache |
|---|---|
| Das Zertifikat von Proxmox ist nicht vertrauenswürdig | Falsche CA, oder die Adresse in `PVE_URLS` steht nicht im Zertifikat des Hosts |
| Proxmox lehnt den API-Token ab | `PVE_TOKEN_ID` oder `PVE_TOKEN_SECRET` stimmt nicht |
| Dem API-Token fehlen Rechte | Eine der beiden `acl`-Zeilen fehlt |
| Dem API-Token fehlt das Recht zum Steuern | `VM.PowerMgmt` fehlt in der Rolle |
| Keine Dienste sichtbar | `VM.Audit` fehlt für Nutzer oder Token |

## Bekannte Grenzen

- Vorhandene Backups sind nicht sichtbar. Proxmox verlangt dafür weitere Schreibrechte. Die App zeigt nur, ob ein Backup-Auftrag besteht.
- Den Füllstand der Platte meldet Proxmox nur bei Containern, nicht bei VMs.
