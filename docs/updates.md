# Updates

Für Updates muss der [Update Agent](update-agent.md) laufen. Die Bilder stammen aus der Demo mit erfundenen Daten.

> [!IMPORTANT]
> **Updates sind nur in Containern (LXC) möglich, nicht in VMs.**
> - **App-Updates:** nur bei Containern aus den [Proxmox VE Community Scripts](https://community-scripts.org)
> - **OS-Updates:** bei allen Containern mit Debian oder Ubuntu, auch ohne Community Scripts

Es gibt zwei Arten von Updates, jede mit eigenem Reiter unter „Updates“:

| Reiter | Was aktualisiert wird | Welche Container |
|---|---|---|
| **Apps** | die App im Container, zum Beispiel n8n | aus den Community Scripts, erkennbar am Tag `community-script` |
| **OS** | die Pakete von Debian oder Ubuntu darunter | alle mit Debian oder Ubuntu, auch ohne Community Scripts |

VMs und die [Proxmox-Hosts](#proxmox-hosts) aktualisierst du von Hand. Für Undryx Server selbst gibt es eine Schaltfläche auf der Startseite, die Pakete in seinem Container installierst du [von Hand](#container-von-undryx-server). Alpine wird nur unter „Apps“ unterstützt.

## Apps

<img src="bilder/anleitungen/de/updates.webp" width="640" alt="Seite Updates, Reiter Apps mit ausgewählten Containern">

1. Container anhaken oder „Alle auswählen“ anklicken. „Auswahl aufheben“ steht unten in der Leiste.
2. Rechts daneben wählen, was vorher passiert: **Snapshot**, **Backup** oder **Ohne Sicherung**. Für alle gemeinsam legst du es unten unter „Optionen für diesen Lauf“ fest.
3. „Jetzt aktualisieren“. Die Container werden nacheinander aktualisiert, nie zwei gleichzeitig.

Die Linie zeigt, wie weit der Lauf ist, und darunter siehst du den Schritt des aktuellen Containers: Prüfen, Sichern, Update, Funktionscheck. Das gilt auch für Läufe nach Zeitplan.

Einen einzelnen Container aktualisierst du auch auf seiner Seite. Dort siehst du das Protokoll live und legst fest, welche Sicherung für ihn normalerweise gilt.

Bei manchen Containern ist unbekannt, ob es ein Update gibt. Der Grund steht dabei. Lässt sich nur die Version nicht vergleichen, kannst du trotzdem aktualisieren. Ist der Container aus, starte ihn zuerst.

**Ohne Update-Befehl:** Einige Apps aktualisierst du in ihrer eigenen Weboberfläche, zum Beispiel AdGuard Home und WordPress. Die Community Scripts haben dafür keinen Update-Befehl. Bei Frigate brauchst du für eine neue Version einen neuen Container. Solche Apps stehen in einem eigenen Abschnitt, mit einem Hinweis, wie es dort geht, und der neuesten Version, wenn sie bekannt ist. Die Pakete des Systems darunter aktualisierst du weiter unter „OS“.

**Hinweise vor dem Update:** Manche Updates brauchen mehr als einen Klick. Dann steht das mit einem Warndreieck beim Update:

- **Fragen:** Der Wechsel auf eine neue Hauptversion geht nur in der Konsole, zum Beispiel bei Paperless-ngx von Version 2 auf 3. Von der App aus hält das Update an oder bleibt bei der alten Version.
- **Ohne Rückfrage:** ERPNext wechselt von Version 15 direkt auf 16. Wähle vorher „Snapshot“ oder „Backup“.
- **Neuer Container nötig:** zum Beispiel bei qBittorrent 4 und Profilarr 1.

Der Hinweis ändert nichts an der Auswahl. „Alle auswählen“ und Zeitpläne nehmen diese Apps weiter mit. Die Hinweise stammen aus den Community Scripts und sind nicht vollständig, lies vor großen Updates deshalb auch die Hinweise des Projekts.

## OS

<img src="bilder/anleitungen/de/os-updates.webp" width="640" alt="Seite Updates, Reiter OS mit der Zahl der Pakete pro Container">

Das entspricht `apt update` und `apt upgrade`. Bei jedem Container steht, wie viele Pakete warten und wie viele davon Sicherheitsupdates sind.

- **Neustart:** Der Container startet danach neu, wenn seine Programme sonst alte Pakete weiter nutzen würden. Der Dienst ist dann kurz nicht erreichbar.
- **Pakete aus anderen Quellen:** Manche Apps sind selbst ein Paket, zum Beispiel OpenProject oder Grafana. Sie werden mit aktualisiert. Undryx Server zeigt vorher, welche das sind.
- **Eigene Einstellungen** in den Dateien des Systems bleiben erhalten.
- **Neue Hauptversion**, zum Beispiel von Debian 12 auf 13: Das übernimmt Undryx Server nicht.

### Container von Undryx Server

<img src="bilder/anleitungen/de/eigener-container.webp" width="640" alt="Abschnitt Undryx Server: sechs Pakete warten, darunter der Befehl zum Aktualisieren">

Unter der Liste steht auch, wie viele Pakete im Container von Undryx Server warten. **Hier zeigt die App sie nur an**, denn das Update könnte sie währenddessen selbst neu starten. Zeitpläne und „Alle auswählen“ schließen ihn nie ein.

1. Warte, bis keine anderen Updates mehr laufen.
2. Wähle in Proxmox den Container aus, öffne „Konsole“ und melde dich als `root` an.
3. Gib `apt update && apt upgrade` ein.

Etwa eine Minute danach prüft die App automatisch erneut.

### Profi-Ansicht

<img src="bilder/anleitungen/de/profi-ansicht.webp" width="640" alt="Profi-Ansicht mit Lücken, Scores und Markierung für schon ausgenutzte Lücken">

Du schaltest sie unter „Einstellungen“ > „Anzeige auf diesem Gerät“ ein, für jedes Gerät einzeln. Am Anfang ist sie aus. Ist sie an, siehst du unter „Updates“ > „OS“ bei jedem Container, welche bekannten Sicherheitslücken (CVE) das Update schließt. Aufgeklappt steht dort jedes Paket mit alter und neuer Version. Unter „Updates“ > „Apps“ steht dasselbe für die Updates der Apps.

| Anzeige | Bedeutung |
|---|---|
| **Score** | Wie schwerwiegend die Lücke sein kann, von 0 bis 10 (CVSS 3, oder CVSS 4, wenn es nur den gibt). Ab 9 kritisch, ab 7 hoch, ab 4 mittel |
| **Wird schon ausgenutzt** | Angreifer nutzen die Lücke bereits, laut der [Liste der US-Behörde CISA](https://www.cisa.gov/known-exploited-vulnerabilities-catalog). Hier zuerst aktualisieren |
| **Unbekannt** | Es gibt keine Daten, zum Beispiel bei den meisten Paketen, die nicht von Debian oder Ubuntu kommen |
| **Nur neu gepackt** | Das Programm hat dieselbe Version wie vorher, nur das Paket ist neu |

- **Der Score ist kein Urteil über deinen Container.** Er sagt nichts darüber aus, ob die Lücke dich dort tatsächlich betrifft.
- **Was übertragen wird:** Namen und Versionen der Pakete an [OSV.dev](https://osv.dev), eine offene Datenbank von Google. Bei den Apps fragt die App GitHub nach dem jeweiligen Projekt. Namen und Adressen deiner Container werden nicht übertragen. Ist die Ansicht aus, wird nichts abgefragt.
- **Push:** Mit der Profi-Ansicht kannst du dir melden lassen, wenn eine Lücke [schon ausgenutzt wird](benachrichtigungen.md#ausgenutzte-sicherheitslücken). Dafür fragt die App auch nach, wenn kein Browser offen ist.
- **Bekannte Programme aus anderen Quellen:** Hier vergleicht die App die Version des Programms selbst. Möglich ist das bei PHP, Node.js, Java, Python, .NET, Apache, Tomcat, nginx, HAProxy, MariaDB, PostgreSQL, MongoDB, Redis, Valkey, Elasticsearch, Kibana, Logstash, Grafana, RabbitMQ, Cassandra, CouchDB, GitLab, Jenkins, Vault, Consul, containerd, Caddy, CrowdSec, NetBird und GitHub CLI, wenn sie über `apt` installiert sind. Bei Docker selbst, MySQL, InfluxDB, Zabbix und Jellyfin reichen die Daten dafür nicht aus.
- **Neue Lücken** stehen in der Datenbank manchmal erst einige Tage nach dem Update. Verschiebe ein Update deshalb nicht, nur weil dort „Schließt keine bekannten Lücken“ steht.
- **Lücken im Kernel** zählen nicht mit, weil Container den Kernel vom Host nutzen.
- **Eigener Container:** Auch beim Container von Undryx Server siehst du die Pakete und Lücken. Aktualisieren musst du ihn weiter selbst.
- **Hosts:** Auch bei den [Proxmox-Hosts](#proxmox-hosts) siehst du die Lücken, außer bei Paketen von Proxmox.
- **Apps:** Hier zählen die Sicherheitsmeldungen, die das Projekt auf GitHub veröffentlicht. Sagt eine Meldung nicht eindeutig, welche Versionen betroffen sind, steht „unklar“ dabei. Hat ein Projekt noch nie etwas gemeldet, bleibt es bei „unbekannt“, denn Lücken kann es trotzdem haben. Der [Sicherheitsbericht](ueberwachen.md#sicherheitsbericht) führt diese Lücken auch auf.

## Proxmox-Hosts

<img src="bilder/anleitungen/de/hosts.webp" width="640" alt="Abschnitt Proxmox-Hosts: ein Host mit Updates, einer mit offenem Neustart, einer unbekannt">

Unter „Updates“ > „OS“ steht unterhalb der Container, was auf den Hosts wartet. **Undryx Server zeigt es nur an.** Zeitpläne und „Alle auswählen“ schließen die Hosts nie ein.

| Beim Host steht | Bedeutung |
|---|---|
| **Manuelles Update nötig** | Es warten Updates. „So aktualisierst du einen Host“ zeigt die Schritte und den Befehl |
| **Neustart offen** | Ein neuer Kernel ist installiert, läuft aber erst nach einem Neustart |
| **Grüner Haken** | Aktuell |
| **Nicht alle Paketquellen haben geantwortet** | Unbekannt, ob etwas fehlt. Oft ist es die Enterprise-Quelle ohne Abonnement |

- **Ein Host nach dem anderen:** Beim Neustart sind alle Dienste auf ihm kurz nicht erreichbar.
- **Profi-Ansicht:** Sie zeigt auch hier die geschlossenen Lücken, aber nur für Pakete von Debian. Für die Pakete von Proxmox und den Kernel steht dort „Unbekannt“.
- **Wie aktuell ist das?** Der Agent prüft alle 6 Stunden, und sofort, wenn du auf dem Host etwas installiert hast.

## Vorher sichern und zurückrollen

| Auswahl | Dauer | Wiederherstellen |
|---|---|---|
| **Snapshot** | Sekunden | mit einem Klick auf „Zurückrollen“ beim Dienst |
| **Backup** | länger, je nach Größe | nur in Proxmox, von Hand |
| **Nichts** | keine | nicht möglich |

- **Zurückrollen löscht**, was seit dem Update hinzugekommen ist. Automatisch geschieht das nur, wenn du es [im Zeitplan einschaltest](#automatisch-zurückrollen).
- **Ein Snapshot pro Container:** Ein OS-Update ersetzt den Snapshot vom letzten App-Update und umgekehrt. Zurückrollen kannst du nur das letzte Update.
- **Alte Update-Snapshots** löscht Undryx Server nach 7 Tagen, einstellbar unter „Einstellungen“. Welche es gerade gibt, steht unter „Backups“ unterhalb der Dienste. Deine eigenen Snapshots bleiben immer erhalten.
- **Nicht bei jedem Container ist ein Snapshot möglich:** Er ist nicht möglich, wenn der Container einen Ordner vom Host nutzt oder eine seiner Platten auf einem Speicher ohne Snapshots liegt, häufig zum Beispiel auf NFS. „Snapshot“ ist dann ausgegraut, und „Backup“ ist vorgewählt. Ein Ordner vom Host ist nicht im Backup enthalten.
- **Zusätzliche Platten** eines Containers sichert Proxmox nur mit, wenn dort der Haken „Backup“ gesetzt ist: beim Container unter „Ressourcen“ > Mount Point. Fehlt er, zeigt die App die Platte unter „Nicht im Backup“ an.
- **Zu wenig Speicherplatz:** Ist der Speicher zu voll, startet kein Update. Die Grenze steht unter „Einstellungen“, voreingestellt sind 85 %.

## Zeitpläne

<img src="bilder/anleitungen/de/zeitplaene.webp" width="640" alt="Seite Zeitpläne mit einem Plan für Apps und dem Verlauf seiner Läufe">

Im Hauptmenü „Zeitpläne“ öffnen, dann „Neuer Zeitplan“:

| Feld | Auswahl |
|---|---|
| Was aktualisieren | Apps oder OS. Für beides legst du zwei Zeitpläne an |
| Wie oft | täglich, wöchentlich oder monatlich, mit Uhrzeit |
| Welche Container | alle mit Updates, auch künftige, oder nur bestimmte |
| Vorher sichern | Snapshot, Backup, Nichts oder „Wie beim Dienst“ |
| Bei Fehler automatisch zurückrollen | ein oder aus, nur bei Apps mit Snapshot |
| Übrige Container nach einem Fehler | mit dem nächsten Container fortfahren oder anhalten |

Mit „Jetzt ausführen“ testest du einen Zeitplan sofort. Das Ergebnis steht auf der Startseite und im Verlauf.

- **„Wie beim Dienst“** verwendet die Einstellung jedes Containers. Steht dort „Nichts“, läuft das Update ohne Sicherung, und der alte Stand lässt sich nicht wiederherstellen.
- **Container, bei denen kein Snapshot möglich ist,** bekommen stattdessen ein Backup.
- **Nur echte Updates:** Container ohne neue oder mit unbekannter Version bleiben unberührt.
- **Andere Aufgaben:** Bei anderen Updates oder einem Backup wartet der Zeitplan bis zu 2 Stunden. Ist der Start dann noch nicht möglich, entfällt er bis zum nächsten Termin, und die Startseite nennt den Grund.
- **Undryx Server war ausgeschaltet:** Verpasste Termine werden nicht nachgeholt.

### Verlauf

Unter jedem Zeitplan zeigt eine Zeitachse, wann er lief und wann er wieder läuft. Tippe einen Lauf an, um das Ergebnis für jeden Container zu sehen.

| Zeichen | Bedeutung |
|---|---|
| Grüner Ring | Alles aktualisiert |
| Gelber Punkt | Nicht alles aktualisiert: Ein Container wurde übersprungen oder zurückgerollt, oder ein manuelles Update ist nötig |
| Roter Punkt mit Kreuz | Mindestens ein Update ist fehlgeschlagen |
| Kleiner grauer Punkt | Es gab nichts zu tun |
| Gelber Ring mit gepunktetem Rand | Nicht gestartet, zum Beispiel weil gerade ein Backup lief. Es wurde nichts verändert |
| Ringe hinter „jetzt“ | Die nächsten Termine, der erste pulsiert leicht |

Zu sehen sind bei täglichen Zeitplänen 2 Wochen, bei wöchentlichen 12 Wochen und bei monatlichen 1 Jahr. Löschst du einen Zeitplan, wird auch sein Verlauf gelöscht.

### Automatisch zurückrollen

Läuft ein Dienst nach einem geplanten Update nicht mehr, stellt Undryx Server den Snapshot wieder her und meldet es dir. Der Schalter steht im Zeitplan und ist am Anfang aus.

1. **Vor dem Update** ruft der Update Agent die Adresse des Dienstes auf, so wie dein Browser.
2. **Nach dem Update** hat der Dienst bis zu 5 Minuten Zeit. Er muss fünfmal hintereinander antworten.
3. **Antwortet er nicht**, wird der Snapshot wiederhergestellt. Danach prüft der Agent noch einmal.

- **Welche Container:** alle, die im Zeitplan einen Snapshot bekommen. Bei „Wie beim Dienst“ entscheidet das jeder Container für sich. Container mit „Backup“ oder „Nichts“ rollt die App nie zurück.
- **Was verloren geht:** alles, was seit dem Snapshot hinzugekommen ist, also meist wenige Minuten.
- **Adresse:** Es zählt der Link des Dienstes oder die „Adresse für den Funktionscheck“ in seinen Einstellungen. Sie muss die IP des Containers selbst enthalten, zum Beispiel `http://192.168.1.20:5678`. Ein Name oder die Adresse eines Reverse Proxys funktioniert nicht.
- **Im Zweifel keine Änderung:** Lief der Dienst schon vorher nicht oder ist er gar nicht erreichbar, etwa weil das Netzwerk ausfällt, bleibt alles, wie es ist. Der Grund steht beim Dienst.
- **Die Version wird übersprungen:** Kein Zeitplan versucht sie noch einmal, erst die nächste wird wieder installiert. Von Hand ist das Update jederzeit möglich.
- **Abgestürzte Dienste:** Nach jedem Update prüft der Agent auch, ob im Container ein Dienst abgestürzt ist, der vorher lief. Dann gilt das Update als fehlgeschlagen, und der Name steht im Protokoll. Solange die Adresse noch antwortet, rollt die App deshalb aber nicht zurück.
- **Was die Prüfung nicht erkennt:** ob in der App alles stimmt. Es zählt nur, ob sie antwortet und ob ein Dienst abgestürzt ist. Programme in Docker sieht sie nicht einzeln.

## Eine Paketquelle braucht deine Zustimmung

Manchmal ändert eine Paketquelle ihre Angaben, zum Beispiel ihren Namen („Label“). `apt` nutzt sie dann erst wieder, wenn du zustimmst. Die Pakete aus den übrigen Quellen sind trotzdem aktualisiert.

1. Prüfe, ob die Änderung stimmen kann. Am besten siehst du auf der Seite des Projekts nach, von dem die Quelle stammt.
2. Öffne in Proxmox die Konsole des Containers und gib den Befehl aus der Meldung ein, zum Beispiel:

   ```sh
   apt update --allow-releaseinfo-change-label
   ```
3. Starte das OS-Update in Undryx Server noch einmal.

Undryx Server stimmt nie von sich aus zu. Der Befehl gilt für alle Quellen des Containers, bei denen sich diese Angabe geändert hat.

## Fehlerbehebung

| Meldung | Lösung |
|---|---|
| Update-Befehl nicht möglich | Dem Container fehlt das Tag `community-script`. Stammt er aus den Community Scripts, ergänze es in Proxmox |
| Manuelles Update nötig | Das Update stellt Fragen. Gib in der Konsole des Containers `update` ein |
| Der Update-Befehl ist veraltet | [So reparierst du ihn](update-agent.md#der-update-befehl-ist-veraltet) |
| Eine Paketquelle braucht deine Zustimmung | [So stimmst du zu](#eine-paketquelle-braucht-deine-zustimmung) |
| Eine Paketquelle war nicht abrufbar | Die Meldung nennt die Quelle, der Grund steht im Protokoll. Oft ist sie nur kurz nicht erreichbar oder veraltet |
| Nicht alle Paketquellen haben geantwortet | Das Protokoll nennt die Quelle nicht. `apt update` in der Konsole des Containers zeigt, welche es ist |
| Für die Lücken ist der Update Agent zu alt | Aktualisiere ihn unter „Einstellungen“ > „Update Agent“ |
| Meldungen zum Update Agent | [Update Agent: Fehlerbehebung](update-agent.md#fehlerbehebung) |
