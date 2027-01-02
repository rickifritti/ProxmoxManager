<div align="center">

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/bilder/readme/schriftzug-dunkel.svg"><img src="docs/bilder/readme/schriftzug-hell.svg" width="260" alt="Undryx"></picture>

# Undryx Server

**Eine einfache Web-Oberfläche für deinen Proxmox-Cluster zu Hause.**<br>Sie zeigt, ob alles läuft, und aktualisiert deine Container, mit Snapshot davor.<br>Früher: ProxmoxManager

[![Tests](https://github.com/rickifritti/undryx-server/actions/workflows/tests.yml/badge.svg)](https://github.com/rickifritti/undryx-server/actions/workflows/tests.yml)
[![Components](https://github.com/rickifritti/undryx-server/actions/workflows/components.yml/badge.svg)](https://github.com/rickifritti/undryx-server/actions/workflows/components.yml)
[![Release](https://img.shields.io/github/v/release/rickifritti/undryx-server?include_prereleases&label=release)](https://github.com/rickifritti/undryx-server/releases)
[![License](https://img.shields.io/github/license/rickifritti/undryx-server)](https://github.com/rickifritti/undryx-server/blob/main/LICENSE)
[![GitHub Stars](https://img.shields.io/github/stars/rickifritti/undryx-server?style=flat)](https://github.com/rickifritti/undryx-server/stargazers)

[English](README.md) · **Deutsch**

### [▶ Demo ausprobieren](https://undryx.com/de/#try)

[Einrichten](#einrichten) · [Handy](#auf-dem-handy) · [Anleitungen](#mehr-dazu) · [Versionen](https://github.com/rickifritti/undryx-server/releases)

<a href="https://undryx.com/de/#try"><img src="docs/bilder/readme/de/update.webp" alt="Ein Update im Zeitraffer: zwei Container auswählen, Snapshot, Update, Funktionscheck, fertig"></a>

</div>

## Erst der Snapshot, dann das Update

Wähle aus, was aktualisiert werden soll, und tippe auf **Jetzt aktualisieren**. Die Container werden nacheinander bearbeitet: prüfen, sichern, aktualisieren und kontrollieren, ob der Dienst noch läuft.

Schlägt ein Update fehl, stellst du mit **Zurückrollen** den vorherigen Stand wieder her. Das ist bei [Apps und bei den Paketen von Debian und Ubuntu](docs/updates.md) möglich, einzeln oder zusammen.

<a href="docs/updates.md#profi-ansicht"><img src="docs/bilder/readme/de/cve.webp" alt="Sicherheitslücken, die ein Update von Grafana schließt, mit Score und der Markierung „Wird schon ausgenutzt“"></a>

Die Sicherheitslücken siehst du, wenn du in den Einstellungen die [Profi-Ansicht](docs/updates.md#profi-ansicht) einschaltest.

## Funktionen

<p align="center">
  <a href="docs/ueberwachen.md#übersicht"><img src="docs/bilder/readme/de/kachel-uebersicht.webp" width="404" alt="Übersicht: vier Probleme gefunden, dazu Updates, Backups und Speicher auf einen Blick"></a>
  <a href="docs/ueberwachen.md#backups"><img src="docs/bilder/readme/de/kachel-backups.webp" width="404" alt="Backups: 12 von 14 Diensten gesichert, mit Zeitstrahl der letzten zwei Wochen"></a>
  <a href="docs/updates.md#zeitpläne"><img src="docs/bilder/readme/de/kachel-zeitplaene.webp" width="404" alt="Zeitpläne: Verlauf der letzten 12 Wochen mit jedem Lauf und den nächsten Terminen"></a>
  <a href="docs/ueberwachen.md#speicher"><img src="docs/bilder/readme/de/kachel-speicher.webp" width="404" alt="Speicher: pve-2 ist zu 88 Prozent belegt und in etwa 6 Wochen voll"></a>
</p>

**Außerdem:**

- **[Nachricht aufs Handy](docs/benachrichtigungen.md)**, wenn ein Dienst ausfällt oder ein Backup fehlschlägt
- **[Aufgaben](docs/ueberwachen.md#aufgaben):** was Proxmox gerade tut und warum etwas fehlgeschlagen ist
- **[Netzwerk](docs/ueberwachen.md#netzwerk):** warnt dich, wenn eine IP doppelt vergeben ist
- **[Suche](docs/ueberwachen.md#suche)** mit Cmd+K oder Strg+K, auch für Aktionen: „jelly neu“ startet Jellyfin neu
- **Logs, Snapshots und Verlauf** auf der Seite jedes Dienstes
- **[Sicherheitsbericht](docs/ueberwachen.md#sicherheitsbericht)** mit allem, was offen ist, auch als PDF
- **[Zwei-Faktor-Anmeldung](docs/installation.md#passwörter-und-log)** mit jeder Authenticator-App, dazu eine Liste der angemeldeten Geräte
- **Helles und dunkles Design**, das dunkle in vier Farben
- **Deutsch und Englisch**, nach der Sprache deines Browsers oder in den Einstellungen gewählt

## Auf dem Handy

<p><img src="docs/bilder/readme/de/geraete.webp" alt="Undryx Server am Computer mit der Übersicht und auf dem Handy mit der Seite von Jellyfin"></p>

1. Richte das [Zertifikat auf dem Handy ein](docs/installation.md#4-optional-geräte-einrichten), dann warnt der Browser nicht mehr.
2. Lege Undryx Server auf den Startbildschirm:
   - **iPhone:** in Safari auf **Teilen** tippen, dann auf **Zum Home-Bildschirm**.
   - **Android:** in Chrome auf **⋮** tippen, dann auf **Installieren und Verknüpfung erstellen**. In älteren Versionen heißt es **Zum Startbildschirm hinzufügen**.
3. Für Nachrichten lädst du die kostenlose App ntfy. Die Schritte stehen unter [Benachrichtigungen](docs/benachrichtigungen.md#einrichten-mit-ntfy).

## Einrichten

Du brauchst Proxmox VE 9 und einen Host mit Internet. Undryx Server läuft dort in einem eigenen kleinen Container. Auf deinen Geräten öffnest du nur die Adresse im Browser.

### 1. Installieren

In Proxmox einen **Host** anklicken, „Shell“ öffnen und einfügen. Im Cluster kannst du einen beliebigen Host nehmen:

```sh
bash -c "$(curl -fsSL https://github.com/rickifritti/undryx-server/releases/latest/download/install.sh)" -- https://github.com/rickifritti/undryx-server
```

Wähle zuerst die Sprache, für Deutsch `2`. Bei der Nummer des Containers reicht Enter. Lege ein Root-Passwort mit mindestens 8 Zeichen fest. Die Eingabe bleibt unsichtbar.

**Notiere dir am Ende das Passwort für Undryx Server.** Es wird nur dieses eine Mal angezeigt.

### 2. Feste IP geben und starten

Den neuen **Container** `undryx-server` anklicken, dann „Netzwerk“ > `net0` > „Bearbeiten“:

| Feld | Wert |
|---|---|
| IPv4 | Statisch, eine freie IP, zum Beispiel `192.168.1.50/24` |
| Gateway | IP deines Routers, zum Beispiel `192.168.1.1` |
| VLAN-Tag | leer, oder deine VLAN-Nummer |

Danach den Container **starten**.

### 3. Anmelden

Nach etwa einer Minute die IP im Browser öffnen, im Beispiel `https://192.168.1.50`. Der Name ist `admin`, das Passwort hast du dir notiert.

Das Personen-Symbol oben rechts öffnet dein Konto. Dort kannst du das Passwort ändern und die Zwei-Faktor-Anmeldung einschalten.

Die Warnung vor dem Zertifikat ist normal, du kannst sie bestätigen. Mit dem [Zertifikat](docs/installation.md#4-optional-geräte-einrichten) erscheint sie nicht mehr.

### 4. Update Agent einrichten

Übersicht und Steuerung funktionieren auch ohne ihn. Für Updates und die Logs der Container braucht jeder Host dieses kleine Programm.

Öffne „Einstellungen“ > „Update Agent“. Dort stehen für jeden Host deines Clusters die fertigen Befehle zum Kopieren. Darüber steht jeweils, wo du sie eingibst. Das Installieren kann bis zu 3 Minuten dauern, ohne dass etwas angezeigt wird.

Mehrere Hosts, VLANs oder eine Fehlermeldung? Das steht in [Installation](docs/installation.md) und [Update Agent](docs/update-agent.md).

## Was es aktualisieren kann

| | Möglich? |
|---|---|
| **Apps in Containern (LXC)** | Ja, wenn der Container aus den [Community Scripts](https://community-scripts.org) stammt |
| **Debian und Ubuntu in Containern** | Ja, bei allen |
| **Proxmox-Hosts** | Du siehst, was wartet. Aktualisieren musst du sie selbst |
| **VMs** | Nein |

> [!TIP]
> Teste Updates zuerst an einem unwichtigen Container, um den Ablauf kennenzulernen.

## Neue Versionen

Gibt es eine neue Version, steht es auf der Startseite. Mit „Update durchführen“ siehst du, was neu ist, und startest es. Startet die neue Version nicht, wird die alte wiederhergestellt.

Jedes Release ist mit einem Schlüssel signiert, der nicht auf GitHub liegt. Die App installiert nur neue Versionen mit gültiger Signatur.

Auch der Container von Undryx Server braucht Updates für Debian. Unter „Updates“ > „OS“ steht, wie viele warten, mit dem Befehl dafür. Installieren musst du sie [manuell](docs/updates.md#container-von-undryx-server).

Bis v0.6.3 gibt es diese Schaltfläche noch nicht. Gib dann einmal `update` in der Konsole des Containers `proxmoxmanager` ein.

## Mit KI gebaut

Fast den gesamten Code schreibt eine KI, Claude Code von Anthropic. Was gebaut wird, entscheide ich, und die App läuft auf meinem eigenen Proxmox-Cluster.

Der Update Agent läuft auf deinem Host als root. Deshalb ist er eng begrenzt, und jedes Release wird geprüft:

- **Feste Aufträge:** Der Agent kennt nur [vier Aufträge](docs/update-agent.md). Freie Befehle nimmt er nicht an.
- **Nur für die App:** Er antwortet nur ihrer IP, nur mit Token und nur verschlüsselt.
- **Tests:** GitHub testet jedes Release, bevor es gebaut wird. Schlägt dabei etwas fehl, entsteht keins.
- **Signatur:** Updates der App und des Agents werden nur mit gültiger Signatur installiert. Die allererste Installation schützt das noch nicht.
- **Fremde Bausteine:** GitHub prüft sie jede Woche auf bekannte Lücken.

Eine unabhängige Prüfung von außen gab es bisher nicht. Der Code ist offen und kann von jedem geprüft werden. Eine Lücke gefunden? [So meldest du sie privat](SECURITY.de.md).

Übersicht und Steuerung funktionieren auch ohne den Agent. Du kannst also zunächst ohne ihn beginnen.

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

- VMs und die Proxmox-Hosts selbst aktualisiert Undryx Server nicht.
- Von Containern mit einem Ordner vom Host ist kein Snapshot möglich. Dort verwendest du ein Backup, das du nur in Proxmox wiederherstellen kannst.
- Zurückrollen löscht, was seit dem Update hinzugekommen ist, und ist nur für das letzte Update möglich.
- Die IP von VMs ist nicht zu sehen.
- Fällt der Host mit Undryx Server oder dein Internet aus, kommt keine Nachricht.

</details>

Die Bilder zeigen die echte App mit erfundenen Daten aus der Demo.

## Lizenz

Copyright (C) 2026 rickifritti. Undryx Server steht unter der [GNU AGPL, Version 3](LICENSE) (AGPL-3.0-only). Du darfst es nutzen, ändern und weitergeben. Gibst du eine geänderte Version weiter oder lässt andere sie über ein Netzwerk nutzen, musst du ihnen den Quellcode unter derselben Lizenz anbieten.

Die Versionen bis einschließlich v1.4.2 sind unter der MIT-Lizenz erschienen, für sie gilt sie weiterhin.

Die Logos der Apps gehören ihren Projekten und zeigen nur, um welche App es geht. Ihre Formen stammen von [Simple Icons](https://simpleicons.org). Die Logos von [Forgejo](https://codeberg.org/forgejo/meta/src/branch/readme/branding/README.md#logo), gemacht von Caesar Schinas, und [Jellyfin](https://github.com/jellyfin/jellyfin-ux) stehen unter [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.de).
