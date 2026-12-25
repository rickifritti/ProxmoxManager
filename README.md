<h1 align="center">ProxmoxManager</h1>

<p align="center">
  Eine einfache Web-Oberfläche für deinen Proxmox-Cluster zu Hause.<br>
  Sie zeigt, ob alles läuft, und aktualisiert deine Container, mit Snapshot davor.
</p>

<p align="center">
  <b><a href="https://rickifritti.github.io/ProxmoxManager/">Zum Ausprobieren auf der Website</a></b>
  &nbsp;·&nbsp; <a href="#einrichten">Einrichten</a>
  &nbsp;·&nbsp; <a href="#mehr-dazu">Anleitungen</a>
  &nbsp;·&nbsp; <a href="CHANGELOG.md">Was ist neu</a>
</p>

<p align="center">
  <a href="https://rickifritti.github.io/ProxmoxManager/"><img src="docs/bilder/titelbild.png" alt="ProxmoxManager im Browser und auf dem iPhone: vier Probleme gefunden, daneben die Seite Backups"></a>
</p>

<p align="center">
  <a href="docs/updates.md"><img src="docs/bilder/kachel-updates.png" width="410" alt="Updates: Apps und System, mit Sicherung davor"></a>
  <a href="docs/updates.md#zeitpläne"><img src="docs/bilder/kachel-zeitplaene.png" width="410" alt="Zeitpläne: laufen von selbst, bei Fehlern auf Wunsch zurück"></a>
  <a href="docs/ueberwachen.md#backups"><img src="docs/bilder/kachel-backups.png" width="410" alt="Backups: zeigt sofort, wo eins fehlt oder nicht geklappt hat"></a>
  <a href="docs/ueberwachen.md#speicher"><img src="docs/bilder/kachel-speicher.png" width="410" alt="Speicher: warnt, bevor eine Platte vollläuft"></a>
</p>

<p align="center">
  <a href="docs/updates.md#profi-ansicht"><picture><source media="(max-width: 600px)" srcset="docs/bilder/cve-schmal.png"><img src="docs/bilder/cve-breit.png" width="824" alt="Sicherheitslücken: zeigt, welche bekannten Lücken (CVE) ein Update schließt, mit Score und Markierung, wenn Angreifer sie schon ausnutzen"></picture></a>
</p>

Die Lücken zeigt die [Profi-Ansicht](docs/updates.md#profi-ansicht). Du schaltest sie in den Einstellungen ein.

Dazu startest und stoppst du Dienste, siehst dein [Netzwerk](docs/ueberwachen.md#netzwerk) und bekommst eine [Nachricht aufs iPhone](docs/benachrichtigungen.md), wenn etwas ausfällt.

ProxmoxManager läuft in einem eigenen kleinen Container auf Proxmox. Auf deinen Geräten öffnest du nur die Adresse im Browser.

## Was es aktualisieren kann

| | Geht das? |
|---|---|
| **Apps in Containern (LXC)** | Ja, wenn der Container aus den [Community Scripts](https://community-scripts.org) stammt |
| **Debian und Ubuntu in Containern** | Ja, bei allen |
| **Proxmox-Hosts** | Du siehst, was wartet. Aktualisieren musst du sie selbst |
| **VMs** | Nein |

> [!NOTE]
> ProxmoxManager ist noch eine frühe Testversion und läuft auf einem echten Cluster mit zwei Hosts. Probiere Updates zuerst an einem unwichtigen Container.

## Einrichten

Du brauchst Proxmox VE 9 und einen Host mit Internet.

### 1. Installieren

In Proxmox einen **Host** anklicken, „Shell“ öffnen und einfügen. Im Cluster ist egal, welchen:

```sh
bash -c "$(curl -fsSL https://github.com/rickifritti/ProxmoxManager/releases/latest/download/install.sh)" -- https://github.com/rickifritti/ProxmoxManager
```

Bei der Nummer des Containers reicht Enter. Das Root-Passwort denkst du dir aus, mindestens 8 Zeichen. Beim Tippen siehst du nichts.

**Notiere dir am Ende das Passwort für ProxmoxManager.** Es wird nur dieses eine Mal angezeigt.

### 2. Feste IP geben und starten

Den neuen **Container** `proxmoxmanager` anklicken, dann „Netzwerk“ > `net0` > „Bearbeiten“:

| Feld | Wert |
|---|---|
| IPv4 | Statisch, eine freie IP, zum Beispiel `192.168.1.50/24` |
| Gateway | IP deines Routers, zum Beispiel `192.168.1.1` |
| VLAN-Tag | leer, oder deine VLAN-Nummer |

Danach den Container **starten**.

### 3. Anmelden

Nach etwa einer Minute die IP im Browser öffnen, im Beispiel `https://192.168.1.50`. Der Name ist `admin`, das Passwort hast du dir notiert.

Die Warnung vor dem Zertifikat ist normal, du kannst sie bestätigen. So wirst du sie [ganz los](docs/installation.md#4-optional-geräte-einrichten).

### 4. Update-Helfer einrichten

Übersicht und Steuern gehen schon ohne ihn. Für Updates und die Logs der Container braucht jeder Host dieses kleine Programm.

Öffne „Einstellungen“ > „Update-Helfer“. Dort stehen für jeden Host deines Clusters die fertigen Befehle, du kopierst sie nur noch. Darüber steht jeweils, wo sie hingehören. Das Installieren kann bis zu 3 Minuten dauern, ohne dass etwas angezeigt wird.

Mehrere Hosts, VLANs oder eine Fehlermeldung? Das steht in [Installation](docs/installation.md) und [Update-Helfer](docs/update-helfer.md).

## Neue Versionen

Gibt es eine neue Version, steht es auf der Startseite. Mit „Update durchführen“ siehst du, was neu ist, und startest es. Startet die neue Version nicht, kommt die alte zurück.

Bis v0.6.3 gibt es den Knopf noch nicht. Dann einmal `update` in der Konsole des Containers `proxmoxmanager` eingeben.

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
