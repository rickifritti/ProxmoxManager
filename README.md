# ProxmoxManager

Eine einfache Web-Oberfläche für deinen Proxmox-Cluster zu Hause. Sie zeigt, ob alles läuft, und aktualisiert deine Container, mit Snapshot davor.

[Website mit Demo zum Anklicken](https://rickifritti.github.io/ProxmoxManager/) · [Einrichten](#einrichten) · [Anleitungen](#mehr-dazu) · [Änderungen](CHANGELOG.md)

![Übersicht: vier Probleme gefunden, darunter die Karten der Dienste](docs/bilder/uebersicht.png)

## Funktionen

- **[Übersicht](docs/ueberwachen.md):** was ausgefallen ist, wo ein Backup fehlt und wo der Speicher knapp wird
- **[Updates](docs/updates.md):** Apps aus den Community Scripts und die Pakete von Debian und Ubuntu, einzeln oder zusammen
- **[Sicherheitslücken](docs/updates.md#profi-ansicht):** welche CVEs ein OS-Update schließt und ob sie schon ausgenutzt werden. Dafür schaltest du in den Einstellungen die Profi-Ansicht ein
- **[Zeitpläne](docs/updates.md#zeitpläne):** Updates laufen von selbst, bei Fehlern auf Wunsch zurück
- **[Benachrichtigungen](docs/benachrichtigungen.md):** Nachricht aufs iPhone, wenn ein Dienst ausfällt oder ein Backup fehlschlägt

| Updates | Sicherheitslücken |
|---|---|
| <img src="docs/bilder/updates.png" alt="Seite Updates mit den Reitern Apps und OS"> | <img src="docs/bilder/profi-ansicht.png" alt="Lücken, die ein OS-Update schließt, mit Score und Markierung für schon ausgenutzte"> |

| Backups | Zeitpläne |
|---|---|
| <img src="docs/bilder/backups.png" alt="Seite Backups, fehlgeschlagene stehen oben"> | <img src="docs/bilder/zeitplaene.png" alt="Zeitplan mit dem Verlauf der letzten Wochen"> |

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
