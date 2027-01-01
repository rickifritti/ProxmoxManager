# Überwachen und steuern

Alles auf dieser Seite funktioniert ohne den Update Agent, nur für die Logs der Container und die Prüfung der Backup-Dateien ist er nötig. Die Bilder stammen aus der Demo mit erfundenen Daten.

## Übersicht

![Übersicht mit vier Meldungen und den Karten der Dienste](bilder/anleitungen/de/uebersicht.webp)

Oben siehst du sofort, ob alles läuft oder wo Handlungsbedarf besteht. Tippst du auf eine Meldung mit Pfeil, gelangst du direkt an die richtige Stelle.

Ist etwas beabsichtigt, legst du es direkt an der Meldung fest: **„Darf aus sein“** bei einem ausgeschalteten Dienst, **„Kein Backup nötig“** bei fehlenden oder fehlgeschlagenen Backups. Betrifft die Meldung mehrere Dienste, wählst du aus, welche. Sie werden dann nicht mehr gemeldet, auch nicht per Push. In Proxmox ändert sich dadurch nichts. Zurücknehmen kannst du es sofort mit „Rückgängig“ oder später beim Dienst unter „Dienst anpassen“.

- **Ring:** ein Abschnitt pro Dienst. In der Mitte steht, wie viele laufen.
- **Felder:** verfügbare App-Updates, gesicherte Dienste und der vollste Speicher. Ein Klick öffnet die passende Seite. Ein farbiger Punkt weist auf ein Problem hin.

Darunter hat jeder Dienst eine Karte, Favoriten zuerst. Ganz unten stehen die Hosts mit CPU und RAM.

Absichtlich ausgeschaltete Dienste stehen eingeklappt unter „Ausgeschaltet“, außer deine Favoriten. Ein ausgefallener Dienst bleibt immer sichtbar.

Unter „Einstellungen“ wählst du helle oder dunkle Farben. Die „Technik-Ansicht“ zeigt zusätzlich Werte wie CPU und RAM auf den Karten. Die [„Profi-Ansicht“](updates.md#profi-ansicht) zeigt bei Updates die geschlossenen Sicherheitslücken.

<img src="bilder/anleitungen/de/uebersicht-hell.webp" width="640" alt="Übersicht in hellen Farben">

## Ein Dienst im Detail

<img src="bilder/anleitungen/de/dienst.webp" width="640" alt="Seite von Jellyfin mit Zustand, Schaltflächen und Update">

Hier startest du einen Container oder eine VM, fährst sie herunter oder startest sie neu. Dazu kommen Auslastung, Snapshots, Backups, Netzwerk und bei Containern die letzten Logs. Name, Symbol und Link zur App kannst du selbst festlegen.

Seinen eigenen Container schaltet Undryx Server nie aus.

## Backups

<img src="bilder/anleitungen/de/backups.webp" width="640" alt="Seite Backups mit Ring und Zeitstrahl, fehlgeschlagene und zu alte stehen oben">

Die Ampel zeigt pro Dienst, ob und wann das letzte Backup erfolgreich war. Dienste mit Handlungsbedarf stehen oben.

- **Ring:** ein Abschnitt pro Dienst. In der Mitte steht, wie viele gesichert sind.
- **Zeitstrahl:** die letzten 14 Tage für alle Dienste zusammen. Tippe einen Tag an, dann siehst du, was erfolgreich war, was nicht und warum.
- **Striche beim Dienst:** einer pro Tag. Ein roter Strich mit Lücke heißt fehlgeschlagen, ein grauer Punkt heißt, dass für den Tag kein Backup gefunden wurde. Bei einem wöchentlichen Backup sind graue Punkte also normal.
- **Snapshots von Updates** stehen unter den Diensten. Tippe einen an, um beim Dienst den Stand vor dem Update wiederherzustellen.
- **Gelb** wird die Ampel nach 7 Tagen ohne erfolgreiches Backup. Die Zahl änderst du unter „Einstellungen“.
- **Neu angelegt** steht in den ersten 24 Stunden bei einem neuen Container oder einer neuen VM. So lange meldet die App nicht, dass noch ein Backup fehlt. Ein fehlgeschlagenes Backup meldet sie sofort. Klone und wiederhergestellte Backups erkennt sie nicht als neu.
- **Quelle:** die Protokolle von Proxmox. Ob die Backup-Dateien noch vorhanden sind, prüft der [Update Agent](update-agent.md). Ohne ihn erkennt Undryx Server eine gelöschte Datei nicht.

## Aufgaben

<img src="bilder/anleitungen/de/aufgaben.webp" width="640" alt="Seite Aufgaben mit einem laufenden Backup und den letzten Aufgaben nach Tagen">

Alle laufenden und letzten Aufgaben von Proxmox: Backups, Snapshots, Starts und mehr, auch wenn sie nicht über die App gestartet wurden.

- **Karte oben:** gelb-orange, solange etwas läuft. Rot heißt: Gerade läuft nichts, aber in den letzten 24 Stunden ist etwas fehlgeschlagen.
- **Fehlgeschlagen:** Der Grund steht direkt dabei. Mit dem Filter siehst du nur diese Aufgaben.
- **Backups:** Der Auftrag aller Hosts ist eine Zeile. Aufgeklappt siehst du das Ergebnis pro Host und Dienst.
- **Protokoll:** Tippe eine Aufgabe an. Läuft sie noch, wird es automatisch aktualisiert.
- **Wie weit zurück?** Proxmox liefert nur die neuesten Aufgaben. Beim ältesten Backup kann deshalb ein Host fehlen.

## Speicher

<img src="bilder/anleitungen/de/speicher.webp" width="640" alt="Seite Speicher mit Ring, Füllstand und Prognose">

Der Ring zeigt den vollsten Thin-Pool, darunter steht jeder Speicher einzeln. Undryx Server schätzt aus den letzten 30 Tagen, wann er voll sein wird. Gewarnt wird ab 85 %, auch das ist einstellbar.

## Netzwerk

<img src="bilder/anleitungen/de/netzwerk.webp" width="640" alt="Seite Netzwerk mit allen Diensten nach IP und einem Hinweis auf eine doppelte IP">

Die Seite zeigt zu jedem Dienst IP, VLAN und Host. Doppelt vergebene IPs werden hervorgehoben. Du findest die Seite bei jedem Dienst im Abschnitt „Netzwerk“ unter „Alle Netze ansehen“.

Die IP von VMs kann Undryx Server nicht anzeigen.

## Sicherheitsbericht

Unter „Einstellungen“ > „Sicherheitsbericht“ stehen auf wenigen Seiten alle offenen Punkte: wartende Sicherheitsupdates, Neustarts, Backups, Update Agents, die Version der App und die Anmeldung. Zu jedem Punkt steht dabei, wer betroffen ist und was zu tun ist.

- **Als PDF:** „Als PDF speichern“ öffnet das Druckfenster. Dort wählst du noch einmal „Als PDF speichern“.
- **Lücken mit CVE-ID und Score** stehen nur darin, wenn die [Profi-Ansicht](updates.md#profi-ansicht) an ist.
- **„Unbekannt“** heißt: Die App weiß es nicht. Was fehlt, steht am Ende des Berichts.
- **Weitergeben:** Der Bericht enthält keine IP-Adressen, zeigt aber, wo du angreifbar bist. Gib ihn nur an Personen weiter, denen du vertraust.

Der Bericht ist eine automatische Momentaufnahme und keine unabhängige Prüfung.

## Suche

<img src="bilder/anleitungen/de/suche.webp" width="640" alt="Suche mit dem Treffer „Jellyfin neu starten“">

Mit Cmd+K oder Strg+K, auch für Aktionen: „jelly neu“ startet Jellyfin neu.

## Auf dem Smartphone

<p>
  <img src="bilder/anleitungen/de/iphone-uebersicht.webp" width="280" alt="Übersicht auf dem Smartphone">
  <img src="bilder/anleitungen/de/iphone-dienst.webp" width="280" alt="Seite eines Dienstes auf dem Smartphone">
</p>

Lege Undryx Server [auf den Startbildschirm](../README.de.md#auf-dem-handy), dann öffnet er sich wie eine App.
