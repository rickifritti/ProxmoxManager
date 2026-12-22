# Installation auf Proxmox

Die App läuft in einem eigenen kleinen Container (Debian 13, 1 Kern, 1 GB RAM, 8 GB Platte). Ein Befehl legt ihn fertig eingerichtet an und lässt ihn **ausgeschaltet**, damit du zuerst Netzwerk und VLAN einstellen kannst.

Voraussetzung: Das GitHub-Projekt ist öffentlich, und es gibt ein Release, siehe [Neue Version veröffentlichen](#neue-version-veröffentlichen).

## 1. Container anlegen

Auf **einem** Proxmox-Host als root:

```sh
bash -c "$(curl -fsSL https://github.com/rickifritti/ProxmoxManager/releases/latest/download/install.sh)" -- https://github.com/rickifritti/ProxmoxManager
```

Das Skript fragt nach der VMID (Enter nimmt die nächste freie im Cluster) und zweimal nach einem Root-Passwort für den Container. Den Speicher wählt es selbst. Vorgeben geht mit `--vmid 150`, `--storage local-lvm` oder `--bridge vmbr1` am Ende.

| Was es anlegt | Einzelheiten |
|---|---|
| Container `proxmoxmanager` | Unprivilegiert, startet später mit dem Host, bleibt jetzt aus |
| Rolle `ProxmoxManager` und Nutzer `proxmoxmanager@pve` | `VM.Audit`, `Sys.Audit`, `Datastore.Audit`, `VM.PowerMgmt`: lesen und Dienste schalten, sonst nichts |
| API-Token `app-<VMID>` | Liegt nur im Container, für root lesbar |

Am Ende stehen Name und Passwort für den ersten Login in der App. **Das Passwort wird nur dort angezeigt.** Klappt etwas nicht, entfernt das Skript den angefangenen Container und seinen Token wieder.

## 2. Netzwerk einstellen und starten

1. In Proxmox beim Container unter „Netzwerk“ `net0` öffnen und Bridge, VLAN, IP und Gateway einstellen. Voreingestellt ist DHCP auf `vmbr0`. Nimm am besten eine feste IP.
2. Container starten.
3. Nach etwa einer Minute `https://<IP des Containers>` öffnen. Die Adresse steht auch in der Konsole des Containers, sobald du dich dort anmeldest.

Der Container muss die Proxmox-Hosts auf Port 8006 erreichen, für den Update-Helfer auch auf Port 8010. Liegt er in einem anderen VLAN, muss die Firewall dazwischen das erlauben. Zum ersten Start braucht er kein Internet, später für `update` und den Versionsvergleich schon.

Die Konsole in Proxmox fragt nach Name (`root`) und dem Passwort aus Schritt 1. SSH ist standardmäßig aus. Einschalten: `systemctl enable --now ssh`, ausschalten: `systemctl disable --now ssh`. Root meldet sich darüber mit einem Schlüssel an. Passwort vergessen: auf dem Host `pct exec <VMID> -- passwd` ausführen.

**Container, die mit v0.0.5 oder früher angelegt wurden,** öffnen die Konsole weiter ohne Passwort. So stellst du sie um, in der Konsole des Containers:

```sh
passwd && rm /etc/systemd/system/container-getty@1.service.d/override.conf && systemctl daemon-reload
```

Der erste Teil setzt das Passwort, der Rest schaltet die automatische Anmeldung ab dem nächsten Abmelden ab.

## 3. Geräte einrichten

Dieser Schritt ist freiwillig, auf Mac und iPhone wird nichts installiert. Der Container erstellt beim ersten Start sein eigenes Zertifikat. Bis ein Gerät es kennt, warnt der Browser.

In der App unter „Einstellungen“ auf „Zertifikat laden“ tippen, dann:

- **Mac:** Datei doppelklicken, in der Schlüsselbundverwaltung „ProxmoxManager CA“ öffnen und unter „Vertrauen“ auf „Immer vertrauen“ stellen.
- **iPhone:** In Safari laden und das Profil in den Einstellungen installieren. Danach unter Allgemein > Info > Zertifikatsvertrauenseinstellungen einschalten. In Safari „Teilen“ und „Zum Home-Bildschirm“ wählen.

Die CA gilt nur für private IP-Adressen, nie für Seiten im Internet. Ihr Schlüssel bleibt im Container. Ändert sich die IP, erstellt der Container beim nächsten Start ein neues Zertifikat, die Geräte musst du nicht neu einrichten. Vor dem Ablauf erneuert er es selbst.

## App aktualisieren

In der Konsole des Containers:

```sh
update
```

Das holt das neueste Release von GitHub, prüft die Prüfsumme, sichert die Datenbank und startet neu. Startet die neue Version nicht, kommt die alte samt Datenbank zurück. Laufende Container-Updates stört das nicht. Debian selbst aktualisierst du wie gewohnt mit `apt update && apt upgrade`.

## Passwort ändern

In der Konsole des Containers `proxmoxmanager-passwort` eingeben. Der Name beim ersten Login ist `admin`.

## Neue Version veröffentlichen

Ein Tag wie `v1.0.0` genügt. GitHub testet und baut dann das Paket und legt das Release an. Das dauert einige Minuten.

```sh
# MacBook
git tag v1.0.0
git push origin v1.0.0
```

`update` nimmt nur höhere Versionen. Das Projekt muss dafür öffentlich bleiben.

## Einstellungen von Hand

Sie stehen im Container in `/etc/proxmoxmanager/env`. Nach einer Änderung `systemctl restart proxmoxmanager`.

**Neuer Host im Cluster:** seine Adresse in `PVE_URLS` ergänzen, durch Komma getrennt. Fällt ein Host aus, fragt die App den nächsten.

**Nur zusehen, nichts schalten**, auf einem Proxmox-Host:

```sh
pveum role modify ProxmoxManager --privs "VM.Audit Sys.Audit Datastore.Audit"
```

**Bridges auf der Seite eines Hosts anzeigen** braucht zusätzlich das Leserecht `SDN.Audit`:

```sh
pveum role modify ProxmoxManager --privs "SDN.Audit" --append 1
```

**Eigenes Zertifikat:** Nutzt ein Host für die Weboberfläche ein eigenes Zertifikat, zum Beispiel von Let's Encrypt, trage in `PVE_URLS` den Namen aus dem Zertifikat ein. Bei einer öffentlichen CA die Zeile `PVE_CA_FILE` löschen, sonst dort die passende CA angeben. Der Update-Helfer nutzt weiter die CA des Clusters: `HELPER_CA_FILE=/etc/proxmoxmanager/pve-root-ca.pem`.

## Entfernen

Auf dem Proxmox-Host, mit der VMID des Containers. Das löscht auch alle Einstellungen der App.

```sh
pct stop <VMID>
pct destroy <VMID>
pveum user token remove proxmoxmanager@pve app-<VMID>
```

## Wenn etwas nicht klappt

Keine Seite nach dem Start? `journalctl -u proxmoxmanager-setup -n 20` zeigt, ob der Container eine IP bekommen hat.

`journalctl -u proxmoxmanager -n 50` zeigt das Log.

| Meldung in der App | Ursache |
|---|---|
| Das Zertifikat von Proxmox ist nicht vertrauenswürdig | Falsche CA, oder die Adresse in `PVE_URLS` steht nicht im Zertifikat des Hosts |
| Proxmox lehnt den API-Token ab | `PVE_TOKEN_ID` oder `PVE_TOKEN_SECRET` stimmt nicht |
| Dem API-Token fehlen Rechte | Nutzer oder Token hat die Rolle `ProxmoxManager` nicht mehr, siehe in Proxmox unter „Berechtigungen“ |
| Dem API-Token fehlt das Recht zum Steuern | `VM.PowerMgmt` fehlt in der Rolle |
| Keine Dienste sichtbar | `VM.Audit` fehlt für Nutzer oder Token |

## Bekannte Grenzen

- Die Backup-Dateien selbst sind nicht sichtbar, dafür verlangt Proxmox weitere Schreibrechte. Ob und wann ein Backup geklappt hat, liest die App aus den Protokollen von Proxmox. Wird eine Datei später gelöscht, merkt sie das nicht.
- Den Füllstand der Platte meldet Proxmox nur bei Containern, nicht bei VMs.
