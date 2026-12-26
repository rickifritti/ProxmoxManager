<div align="center">

<img src="docs/bilder/readme/icon.svg" width="96" alt="App-Icon">

# ProxmoxManager

**Eine einfache Web-Oberfläche für deinen Proxmox-Cluster zu Hause.**<br>Sie zeigt, ob alles läuft, und aktualisiert deine Container, mit Snapshot davor.

[English](README.md) · **Deutsch**

### [▶ Demo ausprobieren](https://rickifritti.github.io/ProxmoxManager/de/)

[Einrichten](#einrichten) · [iPhone](#auf-dem-iphone) · [Anleitungen](#mehr-dazu) · [Versionen](https://github.com/rickifritti/ProxmoxManager/releases)

<a href="https://rickifritti.github.io/ProxmoxManager/de/"><img src="docs/bilder/readme/de/update.webp" alt="Ein Update im Zeitraffer: zwei Container auswählen, Snapshot, Update, Funktionscheck, fertig"></a>

</div>

## Erst der Snapshot, dann das Update

Wähle aus, was neu werden soll, und tippe auf **Jetzt aktualisieren**. Die Container kommen nacheinander dran: prüfen, sichern, aktualisieren, nachsehen, ob der Dienst noch läuft.

Hat etwas nicht geklappt, holst du mit **Zurückrollen** den Stand von vorher zurück. Das geht mit [Apps und mit den Paketen von Debian und Ubuntu](docs/updates.md), einzeln oder zusammen.

<a href="docs/updates.md#profi-ansicht"><img src="docs/bilder/readme/de/cve.webp" alt="Sicherheitslücken, die ein Update von Grafana schließt, mit Score und der Markierung „Wird schon ausgenutzt“"></a>

Die Sicherheitslücken siehst du, wenn du in den Einstellungen die [Profi-Ansicht](docs/updates.md#profi-ansicht) einschaltest.

## Was drinsteckt

<p align="center">
  <a href="docs/ueberwachen.md#übersicht"><img src="docs/bilder/readme/de/kachel-uebersicht.webp" width="404" alt="Übersicht: vier Probleme gefunden, dazu Updates, Backups und Speicher auf einen Blick"></a>
  <a href="docs/ueberwachen.md#backups"><img src="docs/bilder/readme/de/kachel-backups.webp" width="404" alt="Backups: 12 von 14 Diensten gesichert, mit Zeitstrahl der letzten zwei Wochen"></a>
  <a href="docs/updates.md#zeitpläne"><img src="docs/bilder/readme/de/kachel-zeitplaene.webp" width="404" alt="Zeitpläne: jeden Sonntag um 4 Uhr, mit Snapshot und automatischem Zurückrollen"></a>
  <a href="docs/ueberwachen.md#speicher"><img src="docs/bilder/readme/de/kachel-speicher.webp" width="404" alt="Speicher: pve-2 ist zu 88 Prozent belegt und in etwa 6 Wochen voll"></a>
  <a href="docs/ueberwachen.md#netzwerk"><img src="docs/bilder/readme/de/kachel-netzwerk.webp" width="404" alt="Netzwerk: Warnung vor einer doppelt vergebenen IP"></a>
  <a href="docs/ueberwachen.md#ein-dienst-im-detail"><img src="docs/bilder/readme/de/kachel-dienste.webp" width="404" alt="Dienste: Zustand, Neu starten, Herunterfahren und Auslastung"></a>
</p>

**Und außerdem:**

- **[Nachricht aufs iPhone](docs/benachrichtigungen.md)**, wenn ein Dienst ausfällt oder ein Backup fehlschlägt
- **[Aufgaben](docs/ueberwachen.md#aufgaben):** was Proxmox gerade tut und warum etwas fehlgeschlagen ist
- **[Suche](docs/ueberwachen.md#suche)** mit Cmd+K oder Strg+K, auch für Aktionen: „jelly neu“ startet Jellyfin neu
- **Logs, Snapshots und Verlauf** auf der Seite jedes Dienstes
- **Helles und dunkles Design**
- **Deutsch und Englisch**, nach der Sprache deines Browsers oder in den Einstellungen gewählt

## Auf dem iPhone

<img src="docs/bilder/readme/de/iphone.webp" alt="ProxmoxManager auf zwei iPhones: die Übersicht und die Seite von Jellyfin">

1. Die Adresse von ProxmoxManager in Safari öffnen.
2. Auf **Teilen** tippen und **Zum Home-Bildschirm** wählen.
3. Mit **Hinzufügen** bestätigen.

Damit das iPhone dem Zertifikat vertraut, [richtest du es einmal ein](docs/installation.md#4-optional-geräte-einrichten). Nachrichten kommen über die kostenlose App ntfy, [so geht es](docs/benachrichtigungen.md#einrichten).

## Einrichten

Du brauchst Proxmox VE 9 und einen Host mit Internet. ProxmoxManager läuft dort in einem eigenen kleinen Container. Auf deinen Geräten öffnest du nur die Adresse im Browser.

### 1. Installieren

In Proxmox einen **Host** anklicken, „Shell“ öffnen und einfügen. Im Cluster ist egal, welchen:

```sh
bash -c "$(curl -fsSL https://github.com/rickifritti/ProxmoxManager/releases/latest/download/install.sh)" -- https://github.com/rickifritti/ProxmoxManager
```

Wähle zuerst die Sprache, für Deutsch `2`. Bei der Nummer des Containers reicht Enter. Das Root-Passwort denkst du dir aus, mindestens 8 Zeichen. Beim Tippen siehst du nichts.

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

### 4. Update Agent einrichten

Übersicht und Steuern gehen schon ohne ihn. Für Updates und die Logs der Container braucht jeder Host dieses kleine Programm.

Öffne „Einstellungen“ > „Update Agent“. Dort stehen für jeden Host deines Clusters die fertigen Befehle, du kopierst sie nur noch. Darüber steht jeweils, wo sie hingehören. Das Installieren kann bis zu 3 Minuten dauern, ohne dass etwas angezeigt wird.

Mehrere Hosts, VLANs oder eine Fehlermeldung? Das steht in [Installation](docs/installation.md) und [Update Agent](docs/update-agent.md).

## Was es aktualisieren kann

| | Geht das? |
|---|---|
| **Apps in Containern (LXC)** | Ja, wenn der Container aus den [Community Scripts](https://community-scripts.org) stammt |
| **Debian und Ubuntu in Containern** | Ja, bei allen |
| **Proxmox-Hosts** | Du siehst, was wartet. Aktualisieren musst du sie selbst |
| **VMs** | Nein |

> [!TIP]
> Probiere Updates zuerst an einem unwichtigen Container, dann weißt du, wie es abläuft.

## Neue Versionen

Gibt es eine neue Version, steht es auf der Startseite. Mit „Update durchführen“ siehst du, was neu ist, und startest es. Startet die neue Version nicht, kommt die alte zurück.

Bis v0.6.3 gibt es den Knopf noch nicht. Dann einmal `update` in der Konsole des Containers `proxmoxmanager` eingeben.

## Mehr dazu

| Seite | Inhalt |
|---|---|
| [Überwachen](docs/ueberwachen.md) | Übersicht, Dienste, Backups, Aufgaben, Speicher, Netzwerk, Suche |
| [Updates](docs/updates.md) | Apps, OS, Zeitpläne, Sichern und Zurückrollen |
| [Benachrichtigungen](docs/benachrichtigungen.md) | Einrichten auf dem iPhone, Auswahl, Hilfe bei fehlendem Push |
| [Update Agent](docs/update-agent.md) | Einrichten, aktualisieren, Token, von Hand, Entfernen |
| [Installation](docs/installation.md) | Zertifikat, Passwörter, API-Key, Fehlermeldungen, Entfernen |
| [Entwicklung](docs/entwicklung.md) | Demo ohne Proxmox, Tests, Stand des Projekts |
| [Änderungen](CHANGELOG.md) | Was in welcher Version neu ist |

<details>
<summary><b>Bekannte Grenzen</b></summary>

- VMs und die Proxmox-Hosts selbst aktualisiert ProxmoxManager nicht.
- Container mit einem Ordner vom Host können keinen Snapshot. Dort nimmst du ein Backup, zurück geht es dann nur in Proxmox.
- Zurückrollen löscht, was seit dem Update dazugekommen ist, und geht nur für das letzte Update.
- Die IP von VMs ist nicht zu sehen.
- Fällt der Host mit ProxmoxManager oder dein Internet aus, kommt keine Nachricht.

</details>

Die Bilder zeigen die echte App mit erfundenen Daten aus der Demo.

## Lizenz

[MIT](LICENSE)
