<div align="center">

<img src="docs/bilder/readme/icon.svg" width="96" alt="App-Icon">

# ProxmoxManager

**Eine einfache Web-Oberfläche für deinen Proxmox-Cluster zu Hause.**<br>Sie zeigt, ob alles läuft, und aktualisiert deine Container, mit Snapshot davor.

[English](README.md) · **Deutsch**

### [▶ Demo ausprobieren](https://rickifritti.github.io/ProxmoxManager/de/)

[Einrichten](#einrichten) · [Handy](#auf-dem-handy) · [Anleitungen](#mehr-dazu) · [Versionen](https://github.com/rickifritti/ProxmoxManager/releases)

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
  <a href="docs/ueberwachen.md#ein-dienst-im-detail"><img src="docs/bilder/readme/de/kachel-dienste.webp" width="404" alt="Dienste: Immich und Jellyfin laufen, Paperless ist ausgefallen"></a>
</p>

**Und außerdem:**

- **[Nachricht aufs Handy](docs/benachrichtigungen.md)**, wenn ein Dienst ausfällt oder ein Backup fehlschlägt
- **[Aufgaben](docs/ueberwachen.md#aufgaben):** was Proxmox gerade tut und warum etwas fehlgeschlagen ist
- **[Suche](docs/ueberwachen.md#suche)** mit Cmd+K oder Strg+K, auch für Aktionen: „jelly neu“ startet Jellyfin neu
- **Logs, Snapshots und Verlauf** auf der Seite jedes Dienstes
- **[Zwei-Faktor-Anmeldung](docs/installation.md#passwörter-und-log)** mit jeder Authenticator-App, dazu eine Liste der angemeldeten Geräte
- **Helles und dunkles Design**, das dunkle in vier Farben
- **Deutsch und Englisch**, nach der Sprache deines Browsers oder in den Einstellungen gewählt

## Auf dem Handy

<p><img src="docs/bilder/readme/de/iphone.webp" alt="ProxmoxManager auf zwei Handys: die Übersicht und die Seite von Jellyfin"></p>

1. Richte das [Zertifikat auf dem Handy ein](docs/installation.md#4-optional-geräte-einrichten), dann warnt der Browser nicht mehr.
2. Leg ProxmoxManager auf den Startbildschirm:
   - **iPhone:** in Safari auf **Teilen** tippen, dann auf **Zum Home-Bildschirm**.
   - **Android:** in Chrome auf **⋮** tippen, dann auf **Installieren und Verknüpfung erstellen**. In älteren Versionen heißt es **Zum Startbildschirm hinzufügen**.
3. Für Nachrichten lädst du die kostenlose App ntfy, [so geht es](docs/benachrichtigungen.md#einrichten).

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

Das Personen-Symbol oben rechts öffnet dein Konto. Dort kannst du das Passwort ändern und die Zwei-Faktor-Anmeldung einschalten.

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

Jedes Release ist mit einem Schlüssel unterschrieben, der nicht auf GitHub liegt. Die App installiert nur neue Versionen mit gültiger Unterschrift.

Auch der Container von ProxmoxManager braucht Updates für Debian. Unter „Updates“ > „OS“ steht, wie viele warten, mit dem Befehl dafür. Installieren musst du sie [selbst](docs/updates.md#container-von-proxmoxmanager).

Bis v0.6.3 gibt es den Knopf noch nicht. Dann einmal `update` in der Konsole des Containers `proxmoxmanager` eingeben.

## Mit KI gebaut

Fast den gesamten Code schreibt eine KI, Claude Code von Anthropic. Was gebaut wird, entscheide ich, und die App läuft auf meinem eigenen Proxmox-Cluster.

Der Update Agent läuft auf deinem Host als root. Deshalb ist er eng begrenzt, und jedes Release wird geprüft:

- **Feste Aufträge:** Der Agent kennt nur [vier Aufträge](docs/update-agent.md). Freie Befehle nimmt er nicht an.
- **Nur für die App:** Er antwortet nur ihrer IP, nur mit Token und nur verschlüsselt.
- **Tests:** GitHub testet jedes Release, bevor es gebaut wird. Schlägt dabei etwas fehl, entsteht keins.
- **Unterschrift:** Updates der App und des Agents werden nur mit gültiger Unterschrift installiert. Die allererste Installation schützt das noch nicht.
- **Fremde Bausteine:** GitHub prüft sie jede Woche auf bekannte Lücken.

Eine unabhängige Prüfung von außen gab es bisher nicht. Der Code ist offen, schau gern selbst hinein. Eine Lücke gefunden? [So meldest du sie privat](SECURITY.de.md).

Übersicht und Steuern gehen auch ohne den Agent. Du kannst also erst einmal ohne ihn anfangen.

## Mehr dazu

| Seite | Inhalt |
|---|---|
| [Überwachen](docs/ueberwachen.md) | Übersicht, Dienste, Backups, Aufgaben, Speicher, Netzwerk, Suche |
| [Updates](docs/updates.md) | Apps, OS, Zeitpläne, Sichern und Zurückrollen |
| [Benachrichtigungen](docs/benachrichtigungen.md) | Einrichten auf dem Handy, Auswahl, Hilfe bei fehlendem Push |
| [Update Agent](docs/update-agent.md) | Einrichten, aktualisieren, Token, von Hand, Entfernen |
| [Installation](docs/installation.md) | Zertifikat, Passwörter, Zwei-Faktor-Anmeldung, API-Key, Fehlermeldungen, Entfernen |
| [Sicherheit](docs/sicherheit.md) | Aufbau, Rechte, was passieren kann, Absichern, Backup, Notfall |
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

Die Logos der Apps gehören ihren Projekten und zeigen nur, um welche App es geht. Ihre Formen stammen von [Simple Icons](https://simpleicons.org). Die Logos von [Forgejo](https://codeberg.org/forgejo/meta/src/branch/readme/branding/README.md#logo), gemacht von Caesar Schinas, und [Jellyfin](https://github.com/jellyfin/jellyfin-ux) stehen unter [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.de).
