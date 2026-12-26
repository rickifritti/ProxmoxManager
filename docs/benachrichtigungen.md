# Benachrichtigungen

ProxmoxManager schickt dir eine Nachricht aufs Handy, wenn dich etwas braucht, auch unterwegs. Das läuft über die kostenlose App [ntfy](https://ntfy.sh), ohne Konto. An deinem Router musst du nichts öffnen.

<img src="bilder/anleitungen/de/benachrichtigungen.webp" width="640" alt="Seite Benachrichtigungen mit den drei Schritten zum Einrichten">

## Einrichten

1. In ProxmoxManager „Einstellungen“ > „Benachrichtigungen“ öffnen, „Einschalten“.
2. Auf dem Handy die App ntfy laden und Mitteilungen erlauben: [App Store](https://apps.apple.com/app/ntfy/id1625396347), [Google Play](https://play.google.com/store/apps/details?id=io.heckel.ntfy) oder [F-Droid](https://f-droid.org/packages/io.heckel.ntfy/).
3. In ProxmoxManager das Thema kopieren. In ntfy auf das Plus tippen und es einfügen.
4. „Testnachricht senden“, am besten bei gesperrtem Handy.

Erst nach dem Test verschickt ProxmoxManager echte Meldungen. Weitere Geräte abonnieren einfach dasselbe Thema.

## Wann eine Nachricht kommt

| Auswahl | Wann | Voreingestellt |
|---|---|---|
| Ausfälle | Ein Dienst, ein Host oder Proxmox ist seit 3 Minuten nicht da | an |
| Backups | fehlgeschlagen oder zu alt | an |
| Speicher | Ein Speicher oder die Platte eines Dienstes wird voll | an |
| Probleme bei Updates | Update fehlgeschlagen oder Zeitplan nicht gestartet | an |
| Neue Updates | Für eine App oder das OS gibt es ein Update | aus |
| Neue Version von ProxmoxManager | Einmal pro Version. Die App prüft das einmal am Tag | aus |
| Zeitplan fertig | Geplante Updates haben alle geklappt | aus |

- **Jedes Problem meldet sich einmal**, und noch einmal, wenn es schlimmer wird. Auf Wunsch auch, wenn es behoben ist.
- **Was gleichzeitig kommt**, steht in einer Nachricht.
- **Sprache:** Beim ersten Einschalten nimmt ProxmoxManager die Sprache, in der du die App gerade siehst. Ändern kannst du sie unter „Wie sie aussieht“. Sie gilt für alle Geräte mit dem Thema.
- **Ruhezeit:** Nachts bleibt es auf Wunsch still. Was danach noch offen ist, kommt gesammelt.

## Was verschickt wird

- **Die Nachrichten laufen über den Server ntfy.sh.** Darin stehen Namen wie „Paperless läuft nicht“, aber keine Passwörter und Logs. Mit „Namen weglassen“ steht dort nur „Ein Dienst braucht dich“.
- **Das Thema ist geheim.** Wer es kennt, kann mitlesen. „Neues Thema erzeugen“ macht das alte wertlos.
- **„Antippen öffnet ProxmoxManager“** schickt dessen Adresse mit und geht nur im Heimnetz oder mit VPN. Voreingestellt ist es aus.
- **Eigener ntfy-Server:** geht auch, aber nur ohne Anmeldung. Für das iPhone braucht er die Einstellung [`upstream-base-url`](https://docs.ntfy.sh/config/#ios-instant-notifications).

## Kein Push auf dem iPhone?

Steht die Nachricht in der ntfy-App, aber das iPhone bleibt still, ist ProxmoxManager in Ordnung. Das ist ein [bekanntes Problem von ntfy auf dem iPhone](https://github.com/binwiederhier/ntfy/issues/2217). Der Reihe nach probieren:

1. In den iPhone-Einstellungen bei ntfy „Mitteilungen“ und „Hintergrundaktualisierung“ aus- und wieder einschalten.
2. Das Thema in ntfy löschen und neu hinzufügen.
3. Bei AdGuard oder Pi-hole `ntfy.sh` freigeben.
4. ntfy löschen und neu laden.

Prüfe danach mit einer Testnachricht bei gesperrtem iPhone.

## Grenzen

- Fällt der Host mit ProxmoxManager aus oder zu Hause das Internet, kommt keine Nachricht.
- Verlass dich bei Wichtigem nicht allein auf den Push. Auf der Startseite steht immer alles.
