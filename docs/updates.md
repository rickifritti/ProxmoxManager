# Updates

Dafür muss der [Update-Helfer](update-helfer.md) laufen. Die Bilder stammen aus der Demo mit erfundenen Daten.

> [!IMPORTANT]
> **Updates gehen nur in Containern (LXC), nicht in VMs.**
> - **App-Updates:** nur bei Containern aus den [Proxmox VE Community Scripts](https://community-scripts.org)
> - **OS-Updates:** bei allen Containern mit Debian oder Ubuntu, auch ohne Community Scripts

Es gibt zwei Arten von Updates, jede mit eigenem Reiter unter „Updates“:

| Reiter | Was aktualisiert wird | Welche Container |
|---|---|---|
| **Apps** | die App im Container, zum Beispiel n8n | aus den Community Scripts, erkennbar am Tag `community-script` |
| **OS** | die Pakete von Debian oder Ubuntu darunter | alle mit Debian oder Ubuntu, auch ohne Community Scripts |

VMs, die Proxmox-Hosts und den Container `proxmoxmanager` selbst aktualisierst du von Hand. Alpine geht nur bei „Apps“.

## Apps

<img src="bilder/updates.png" width="640" alt="Seite Updates, Reiter Apps mit ausgewählten Containern">

1. Container anhaken, oder „Alle mit Updates“.
2. Wählen, was vorher passiert: **Snapshot**, **Backup** oder **Nichts**.
3. „Jetzt aktualisieren“. Die Container kommen nacheinander dran, nie zwei gleichzeitig.

Einen einzelnen Container aktualisierst du auch auf seiner Seite. Dort siehst du das Protokoll live und legst fest, welche Sicherung für ihn normalerweise gilt.

Bei manchen Containern ist unbekannt, ob es ein Update gibt. Der Grund steht dabei. Lässt sich nur die Version nicht vergleichen, kannst du trotzdem aktualisieren. Ist der Container aus, starte ihn zuerst.

## OS

<img src="bilder/os-updates.png" width="640" alt="Seite Updates, Reiter OS mit der Zahl der Pakete pro Container">

Das entspricht `apt update` und `apt upgrade`. Bei jedem Container steht, wie viele Pakete warten und wie viele davon Sicherheitsupdates sind.

- **Neustart:** Der Container startet danach neu, wenn seine Programme sonst alte Pakete weiter nutzen würden. Der Dienst ist dann kurz weg.
- **Pakete aus anderen Quellen:** Manche Apps sind selbst ein Paket, zum Beispiel OpenProject oder Grafana. Sie werden mit aktualisiert. ProxmoxManager zeigt vorher, welche das sind.
- **Eigene Einstellungen** in den Dateien des Systems bleiben erhalten.
- **Neue Hauptversion**, zum Beispiel von Debian 12 auf 13: Das macht ProxmoxManager nicht.

## Vorher sichern und zurückrollen

| Auswahl | Dauer | Zurück geht es |
|---|---|---|
| **Snapshot** | Sekunden | mit einem Klick auf „Zurückrollen“ beim Dienst |
| **Backup** | länger, je nach Größe | nur in Proxmox, von Hand |
| **Nichts** | keine | gar nicht |

- **Zurückrollen löscht**, was seit dem Update dazugekommen ist. ProxmoxManager macht das nie von selbst.
- **Ein Snapshot pro Container:** Ein OS-Update ersetzt den Snapshot vom letzten App-Update und umgekehrt. Zurückrollen kannst du nur das letzte Update.
- **Alte Update-Snapshots** löscht ProxmoxManager nach 7 Tagen, einstellbar unter „Einstellungen“. Deine eigenen Snapshots fasst er nie an.
- **Container mit einem Ordner vom Host** können keinen Snapshot. Nimm dort „Backup“. Der Ordner selbst ist nicht im Backup.
- **Zu wenig Platz:** Ist der Speicher zu voll, startet kein Update. Die Grenze steht unter „Einstellungen“, voreingestellt sind 85 %.

## Zeitpläne

<img src="bilder/zeitplaene.png" width="640" alt="Seite Zeitpläne mit einem Plan für Apps und einem für das OS">

„Updates“ > „Zeitpläne“ > „Neuer Zeitplan“ öffnen und wählen:

| Feld | Auswahl |
|---|---|
| Was aktualisieren | Apps oder OS. Für beides legst du zwei Zeitpläne an |
| Wie oft | täglich, wöchentlich oder monatlich, mit Uhrzeit |
| Welche Container | alle mit Updates, auch künftige, oder nur bestimmte |
| Vorher sichern | Snapshot, Backup, Nichts oder „Wie beim Dienst“ |
| Bei einem Fehler | mit dem nächsten Container weitermachen oder anhalten |

Mit „Jetzt ausführen“ probierst du einen Zeitplan sofort aus. Das Ergebnis steht auf der Startseite.

- **„Wie beim Dienst“** nimmt die Einstellung jedes Containers. Steht dort „Nichts“, macht der Zeitplan trotzdem einen Snapshot.
- **Container mit einem Ordner vom Host** bekommen statt eines Snapshots ein Backup.
- **Nur echte Updates:** Container ohne neue oder mit unbekannter Version bleiben unberührt.
- **Etwas anderes läuft gerade?** Bei anderen Updates oder einem Backup wartet der Zeitplan bis zu 2 Stunden. Danach fällt der Termin aus, und die Startseite nennt den Grund.
- **ProxmoxManager war aus?** Verpasste Termine werden nicht nachgeholt.

## Wenn etwas nicht klappt

| Meldung | Lösung |
|---|---|
| Der Update-Befehl geht hier nicht | Dem Container fehlt das Tag `community-script`. Stammt er aus den Community Scripts, ergänze es in Proxmox |
| Bitte selbst machen | Das Update stellt Fragen. Gib in der Konsole des Containers `update` ein |
| Der Update-Befehl ist veraltet | [So reparierst du ihn](update-helfer.md#der-update-befehl-ist-veraltet) |
| Nicht alle Paketquellen haben geantwortet | Eine Quelle im Container ist nicht erreichbar oder veraltet. `apt update` in seiner Konsole zeigt, welche |
| Meldungen zum Update-Helfer | [Update-Helfer: Wenn etwas nicht klappt](update-helfer.md#wenn-etwas-nicht-klappt) |
