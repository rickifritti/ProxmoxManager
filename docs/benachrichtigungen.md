# Benachrichtigungen

Undryx Server benachrichtigt dich auf dem Smartphone, wenn ein Problem auftritt, auch unterwegs. Die Nachrichten werden über die kostenlose App [ntfy](https://ntfy.sh) verschickt, eine Portfreigabe im Router ist nicht nötig. Eine eigene [App für das iPhone](#einrichten-mit-der-iphone-app) ist in Vorbereitung für den App Store.

<img src="bilder/anleitungen/de/benachrichtigungen.webp" width="640" alt="Seite Benachrichtigungen mit den drei Schritten zum Einrichten">

## Einrichten mit ntfy

1. In Undryx Server „Einstellungen“ > „Benachrichtigungen“ öffnen, „ntfy einschalten“.
2. Auf dem Smartphone die App ntfy laden und Mitteilungen erlauben: [App Store](https://apps.apple.com/app/ntfy/id1625396347), [Google Play](https://play.google.com/store/apps/details?id=io.heckel.ntfy) oder [F-Droid](https://f-droid.org/packages/io.heckel.ntfy/).
3. In Undryx Server das Thema kopieren. In ntfy auf das Plus tippen und es einfügen.
4. „Testnachricht senden“, am besten bei gesperrtem Smartphone.

Erst nach dem Test verschickt Undryx Server echte Meldungen. Weitere Geräte abonnieren dasselbe Thema.

## Wann eine Nachricht kommt

| Auswahl | Wann | Voreingestellt |
|---|---|---|
| Ausfälle | Ein Dienst, ein Host oder Proxmox ist seit 3 Minuten nicht erreichbar | an |
| Backups | fehlgeschlagen oder zu alt | an |
| Speicher | Ein Speicher oder die Platte eines Dienstes wird voll | an |
| Probleme bei Updates | Update fehlgeschlagen oder Zeitplan nicht gestartet | an |
| Ausgenutzte Sicherheitslücken | Eine Lücke in einem Dienst oder Host wird schon für Angriffe genutzt, und ein Update dagegen wartet. [Nur mit Profi-Ansicht](#ausgenutzte-sicherheitslücken) | aus |
| Neue Updates | Für eine App oder das OS gibt es ein Update | aus |
| Neue Version von Undryx Server | Einmal pro Version. Die App prüft das einmal am Tag | aus |
| Zeitplan fertig | Alle geplanten Updates waren erfolgreich | aus |

- **Jedes Problem wird einmal gemeldet**, und noch einmal, wenn es sich verschlimmert. Auf Wunsch auch, wenn es behoben ist.
- **Gleichzeitige Meldungen** stehen in einer Nachricht.
- **Sprache:** Beim ersten Einschalten verwendet Undryx Server die Sprache, in der du die App gerade siehst. Ändern kannst du sie unter „Wie sie aussieht“. Sie gilt für alle Geräte.
- **Ruhezeit:** Nachts kommen auf Wunsch keine Nachrichten. Was danach noch offen ist, wird in einer Nachricht zusammengefasst.

### Ausgenutzte Sicherheitslücken

Diese Nachricht heißt: bald aktualisieren. Sie nennt den Dienst oder Host, die Nummer der Lücke (CVE) und welches Update sie schließt.

- **Einschalten:** zuerst „Einstellungen“ > „Profi-Ansicht“, dann hier „Ausgenutzte Sicherheitslücken“. In der iPhone-App geht es genauso, dort steht beides in ihren Einstellungen. Sie gilt für ntfy und für die iPhone-App. Schaltest du die Profi-Ansicht später aus, ist auch diese Nachricht aus.
- **Woher die App das weiß:** aus der [Liste der US-Behörde CISA](https://www.cisa.gov/known-exploited-vulnerabilities-catalog) und den Daten der [Profi-Ansicht](updates.md#profi-ansicht). Dafür fragt sie auch dann nach, wenn kein Browser offen ist.
- **Wie schnell:** Die Liste lädt die App etwa einmal am Tag. Bis zur Nachricht kann es deshalb gut einen Tag dauern.
- **Was sie nicht findet:** Lücken, gegen die es noch kein Update gibt, und Lücken in Programmen ohne Daten. Keine Nachricht heißt also nicht, dass alles sicher ist.

## Was verschickt wird

- **Die Nachrichten laufen über den Server ntfy.sh, bei der iPhone-App über unseren Dienst `push.undryx.com` und Apple.** Darin stehen Namen wie „Paperless läuft nicht“, aber keine Passwörter oder Logs. Mit „Namen weglassen“ steht dort nur „Ein Dienst mit Problemen“.
- **An die iPhone-App sind sie verschlüsselt.** Nur dein iPhone kann sie lesen, weder unser Dienst noch Apple. Der Dienst sieht die Adresse des iPhones bei Apple, deine öffentliche IP und den Zeitpunkt. Mit einem eigenen Schlüssel von Apple gehen sie direkt und unverschlüsselt an Apple.
- **Das Thema von ntfy ist geheim.** Wer es kennt, kann mitlesen. „Neues Thema erzeugen“ macht das alte unbrauchbar.
- **„Antippen öffnet Undryx Server“** betrifft nur ntfy. Es schickt dessen Adresse mit und funktioniert nur im Heimnetz oder mit VPN. Voreingestellt ist es aus.
- **Eigener ntfy-Server:** ist möglich, aber nur ohne Anmeldung. Gib seine Adresse im Heimnetz oder im Internet an. `localhost` nimmt Undryx Server nicht an, denn das wäre sein eigener Container. Für das iPhone braucht er die Einstellung [`upstream-base-url`](https://docs.ntfy.sh/config/#ios-instant-notifications).

## Mit ntfy kein Push auf dem iPhone?

Steht die Nachricht in der ntfy-App, ohne dass das iPhone sie meldet, liegt es nicht an Undryx Server. Es ist ein [bekanntes Problem von ntfy auf dem iPhone](https://github.com/binwiederhier/ntfy/issues/2217). Gehe der Reihe nach vor:

1. In den iPhone-Einstellungen bei ntfy „Mitteilungen“ und „Hintergrundaktualisierung“ aus- und wieder einschalten.
2. Das Thema in ntfy löschen und neu hinzufügen.
3. Bei AdGuard oder Pi-hole `ntfy.sh` freigeben.
4. ntfy löschen und neu laden.

Prüfe danach mit einer Testnachricht bei gesperrtem iPhone.

## Grenzen

- Fällt der Host mit Undryx Server oder deine Internetverbindung zu Hause aus, kommt keine Nachricht.
- Verlasse dich bei wichtigen Diensten nicht allein auf die Push-Nachrichten. Die Startseite zeigt immer alle Meldungen.

## Einrichten mit der iPhone-App

Die App ist in Vorbereitung für den App Store. Sie bekommt die Nachrichten direkt, ntfy ist dafür nicht nötig.

1. In der App „Einstellungen“ > „Benachrichtigungen“ öffnen, einschalten und Mitteilungen erlauben.
2. „Testnachricht senden“, am besten bei gesperrtem iPhone.

Das gilt für jedes iPhone einzeln. Zeigt es nur „In der App gibt es etwas Neues“, konnte es die Nachricht nicht entschlüsseln. Direkt nach einem Neustart geht das erst, wenn du es einmal entsperrt hast. Sonst hilft es, die Nachrichten in der App aus- und wieder einzuschalten.

**App selbst gebaut?** Dann brauchst du einen Schlüssel aus deinem eigenen Entwicklerkonto. Trage ihn ganz unten in den „Einstellungen“ bei „iPhone-App“ ein, mit Key ID und Team ID.

Antippen öffnet in der App den Dienst, um den es geht. Wer sich in der App abmeldet oder das Gerät im Browser entfernt, erhält keine Nachrichten mehr. Eine abgelaufene Anmeldung ändert dagegen nichts.

Auswahl, Ruhezeit und „Namen weglassen“ gelten für beide Wege. Ist auf demselben iPhone auch ntfy eingerichtet, kommt jede Nachricht doppelt.
