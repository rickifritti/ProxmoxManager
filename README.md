# ProxmoxManager

Eine einfache Web-Oberfläche für deinen Proxmox-Cluster zu Hause, für Mac und iPhone. Sie zeigt, ob alles läuft, und aktualisiert deine Container, mit Snapshot davor.

**[Zur Website mit Vorschau zum Anklicken](https://rickifritti.github.io/ProxmoxManager/)**

![Übersicht: vier Probleme gefunden, darunter die Karten der Dienste](docs/bilder/uebersicht.png)

| Updates | Backups | iPhone |
|---|---|---|
| <img src="docs/bilder/updates.png" width="380" alt="Seite Updates mit den Reitern Apps und OS"> | <img src="docs/bilder/backups.png" width="380" alt="Seite Backups, fehlgeschlagene stehen oben"> | <img src="docs/bilder/iphone-uebersicht.png" width="170" alt="Übersicht auf dem iPhone"> |

- **[Überwachen](docs/ueberwachen.md):** Dienste, Backups, Speicher und Netzwerk auf einen Blick, dazu starten, herunterfahren und neu starten
- **[Updates](docs/updates.md):** Apps aus den Community Scripts und die Pakete von Debian und Ubuntu, einzeln, gesammelt oder nach Zeitplan
- **[Benachrichtigungen](docs/benachrichtigungen.md):** Nachricht aufs iPhone, wenn ein Dienst ausfällt oder ein Backup fehlschlägt

ProxmoxManager läuft in einem eigenen kleinen Container auf Proxmox. Auf Mac und iPhone öffnest du nur die Adresse im Browser.

> [!IMPORTANT]
> **Updates gehen nur in Containern (LXC), nicht in VMs.**
> - **App-Updates:** nur bei Containern aus den [Proxmox VE Community Scripts](https://community-scripts.org)
> - **OS-Updates:** bei allen Containern mit Debian oder Ubuntu, auch ohne Community Scripts
> - **Proxmox-Hosts:** Die App zeigt, was wartet. Aktualisieren musst du sie selbst

> **Stand:** frühe Testversion, im Einsatz auf einem echten Cluster mit zwei Hosts. Probiere Updates zuerst an einem unwichtigen Container.

## Einrichten

Du brauchst Proxmox VE 9 und einen Host mit Internet. Den API-Key legt die Installation selbst an.

| Schritt | Nötig? |
|---|---|
| [1. Installieren](#1-installieren) | Ja |
| [2. Netzwerk einstellen und starten](#2-netzwerk-einstellen-und-starten) | Ja |
| [3. Anmelden](#3-anmelden) | Ja |
| [4. Update-Helfer einrichten](#4-update-helfer-einrichten) | Für Updates und Logs |
| [5. Weitere Hosts im Cluster](#5-optional-weitere-hosts-im-cluster) | Nur bei mehreren Hosts |

### 1. Installieren

In Proxmox einen **Host** anklicken, „Shell“ öffnen und einfügen. Im Cluster ist egal, welchen du nimmst:

```sh
bash -c "$(curl -fsSL https://github.com/rickifritti/ProxmoxManager/releases/latest/download/install.sh)" -- https://github.com/rickifritti/ProxmoxManager
```

1. **Nummer des Containers (VMID):** Enter nimmt die nächste freie.
2. **Root-Passwort:** Denk dir eins mit mindestens 8 Zeichen aus. Beim Tippen siehst du nichts. Du brauchst es für die Konsole des Containers.
3. **Notiere dir das Passwort für ProxmoxManager** aus der Ausgabe. Es wird nur dieses eine Mal angezeigt.

Der neue Container `proxmoxmanager` bleibt noch ausgeschaltet.

### 2. Netzwerk einstellen und starten

Den **Container** `proxmoxmanager` anklicken, dann „Netzwerk“ > `net0` > „Bearbeiten“:

| Feld | Wert |
|---|---|
| VLAN-Tag | leer, oder deine VLAN-Nummer |
| IPv4 | Statisch, zum Beispiel `192.168.1.50/24` |
| Gateway | IP deines Routers, zum Beispiel `192.168.1.1` |

Hier kommt eine freie IP für **ProxmoxManager** hin, nicht die des Hosts. DHCP geht auch, dann reserviere die IP im Router. Für den Update-Helfer muss sie immer gleich bleiben.

Danach den Container **starten**.

### 3. Anmelden

Nach etwa einer Minute im Browser öffnen, im Beispiel `https://192.168.1.50`. Der Name ist `admin`, das Passwort hast du in Schritt 1 notiert.

Der Browser warnt vor dem Zertifikat. Das ist normal, du kannst die Warnung bestätigen. Wie sie ganz verschwindet, steht in [Geräte einrichten](docs/installation.md#4-optional-geräte-einrichten).

Übersicht und Steuern funktionieren jetzt.

### 4. Update-Helfer einrichten

Er ist ein kleines Programm auf dem Host und führt dort die Updates aus. ProxmoxManager zeigt dir die fertigen Befehle, deine IPs stehen schon darin:

1. „Einstellungen“ > „Update-Helfer“ öffnen.
2. Oben prüfen, ob IP und VMID von ProxmoxManager stimmen.
3. Beim ersten Host die drei Befehle nacheinander kopieren und einfügen. Darüber steht jeweils, ob in die Shell des **Hosts** oder in die Konsole des **Containers**.
4. Beim Host steht jetzt „Aktuell“. **Mit nur einem Host bist du fertig.**

Das Installieren kann bis zu 3 Minuten dauern, ohne dass etwas angezeigt wird. Bilder und Einzelheiten: [Update-Helfer](docs/update-helfer.md).

### 5. Optional: Weitere Hosts im Cluster

ProxmoxManager installierst du **nicht** noch einmal. Alle Hosts deines Clusters stehen schon unter „Einstellungen“ > „Update-Helfer“, auch solche, die später dazukommen. Bei jedem weiteren Host kopierst du dort zwei Befehle.

Hosts außerhalb des Clusters kennt ProxmoxManager nicht. Dort installierst du ihn einzeln.

## Aktualisieren

Gibt es eine neue Version, steht es auf der Startseite. Klick auf „Update durchführen“, dann siehst du, was neu ist, und startest es mit „Jetzt updaten“. Von selbst installiert sich nichts.

Bis v0.6.3 gibt es den Knopf noch nicht. Dann einmal in der Konsole des Containers `proxmoxmanager`:

```sh
update
```

Startet die neue Version nicht, kommt die alte zurück. Ist danach ein Update-Helfer veraltet, steht es auf der Startseite. Den fertigen Befehl findest du unter „Einstellungen“ > „Update-Helfer“.

## Mehr dazu

| Seite | Inhalt |
|---|---|
| [Überwachen](docs/ueberwachen.md) | Übersicht, Dienste, Backups, Aufgaben, Speicher, Netzwerk, Suche |
| [Updates](docs/updates.md) | Apps, OS, Zeitpläne, Sichern und Zurückrollen |
| [Benachrichtigungen](docs/benachrichtigungen.md) | Einrichten auf dem iPhone, Auswahl, Hilfe bei fehlendem Push |
| [Update-Helfer](docs/update-helfer.md) | Einrichten, aktualisieren, Token, von Hand, Entfernen |
| [Installation](docs/installation.md) | Zertifikat, Passwörter, API-Key, Fehlermeldungen, Entfernen |
| [Entwicklung](docs/entwicklung.md) | Demo ohne Proxmox, Tests, Stand des Projekts |
| [Änderungen](CHANGELOG.md) | Was in welcher Version neu ist |

Alle Bilder stammen aus der Demo mit erfundenen Daten.
