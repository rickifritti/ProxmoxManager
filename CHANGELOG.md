# Changes · Änderungen

Newest version first. Each section is also the text of its release on GitHub. Up to v1.0.0 they are only in German.

Neueste Version zuerst. Jeder Abschnitt steht auch beim passenden Release auf GitHub.

## v1.4.2

### English

The Update Agents on the hosts keep working. Update them too, so that the app knows the versions of more apps.

#### New

- **More apps with a version:** For many more apps from the Community Scripts, the app now knows whether there is a new version, for example for Home Assistant, Node-RED, ESPHome, Pi-hole and Grafana.

- **Apps without an update command:** You update AdGuard Home, WordPress and some other apps on their own web page. For Frigate, you need a new container. These apps now have their own section under “Updates”, with a note and the newest version if it is known. The app no longer shows a button there that does nothing.

- **Notes before an update:** Some updates ask questions, change to a new major version or need a new container. This depends on the version you have installed. The app now says so next to the update, for example for Paperless-ngx, authentik and ERPNext. The notes do not change the selection: “Select all” and schedules still include these apps.

- **Notifications in the iPhone app without a key:** You no longer need a key from Apple. The messages go through our service `push.undryx.com` and are encrypted, only your iPhone can read them. This needs a new version of the iPhone app, which is still in development and not in the App Store yet.

- **New containers and VMs without a backup:** The app no longer reports a missing backup right after you create one. It waits 24 hours, so that the first backup job can run. Until then, the service is listed under “Backups” as “Newly created”. A failed backup is still reported right away.

#### Fixed

- **Wrong comparison:** For some apps, for example authentik and Odoo, the app compared the version of a helper program instead of the app itself. It could then say “up to date” although an update was waiting.
- **Unfinished updates:** If an update was interrupted, the app now shows the version that was installed before, and not the new one.

### Deutsch

Die Update Agents auf den Hosts funktionieren weiter. Aktualisiere sie trotzdem, damit die App bei mehr Apps die Version kennt.

#### Neu

- **Mehr Apps mit Version:** Bei deutlich mehr Apps aus den Community Scripts weiß die App jetzt, ob es eine neue Version gibt, zum Beispiel bei Home Assistant, Node-RED, ESPHome, Pi-hole und Grafana.

- **Apps ohne Update-Befehl:** AdGuard Home, WordPress und einige andere Apps aktualisierst du in ihrer eigenen Weboberfläche. Bei Frigate brauchst du einen neuen Container. Diese Apps haben unter „Updates“ jetzt einen eigenen Abschnitt, mit einem Hinweis und der neuesten Version, wenn sie bekannt ist. Eine Schaltfläche, die nichts bewirkt, gibt es dort nicht mehr.

- **Hinweise vor einem Update:** Manche Updates stellen Fragen, wechseln auf eine neue Hauptversion oder brauchen einen neuen Container. Das hängt davon ab, welche Version installiert ist. Die App schreibt es jetzt direkt zum Update, zum Beispiel bei Paperless-ngx, authentik und ERPNext. An der Auswahl ändern die Hinweise nichts: „Alle auswählen“ und Zeitpläne nehmen diese Apps weiter mit.

- **Benachrichtigungen in der iPhone-App ohne Schlüssel:** Du brauchst keinen Schlüssel von Apple mehr. Die Nachrichten laufen über unseren Dienst `push.undryx.com` und sind verschlüsselt, nur dein iPhone kann sie lesen. Dafür ist eine neue Version der iPhone-App nötig. Sie ist noch in Entwicklung und nicht im App Store.

- **Neue Container und VMs ohne Backup:** Die App meldet ein fehlendes Backup nicht mehr direkt nach dem Anlegen. Sie wartet 24 Stunden, damit der erste Backup-Auftrag laufen kann. Bis dahin steht der Dienst unter „Backups“ als „Neu angelegt“. Ein fehlgeschlagenes Backup meldet sie weiterhin sofort.

#### Behoben

- **Falscher Vergleich:** Bei einigen Apps, zum Beispiel authentik und Odoo, hat die App die Version eines Hilfsprogramms verglichen statt der App selbst. Dann konnte dort „aktuell“ stehen, obwohl ein Update wartete.
- **Unfertige Updates:** Wurde ein Update unterbrochen, zeigt die App jetzt die Version, die vorher installiert war, und nicht schon die neue.

## v1.4.1

### English

The Update Agents on the hosts do not need an update.

#### New

- **New name:** ProxmoxManager is now called **Undryx Server**. Your data, your login, the address and the certificate stay the same. The commands in the console now start with `undryx-`, for example `undryx-password`, and the old ones still work. In new installations the container, the role and the user in Proxmox have the new name too. In existing ones they stay as they are. The project on GitHub is now called `undryx-server`, and the old address still leads there. In your authenticator app, an existing entry is still called ProxmoxManager and continues to work.

- **New sign-in page and app icon:** The page shows the new lettering of Undryx. The orange arrow in the x points back, because after a failed update you get the previous state back. The new app icon is the shield of the iPhone app. A phone may keep the old one until you remove Undryx Server from the home screen and add it again.

- **Package source needs your consent:** If a package source in a container has changed its details, `apt` only uses it again once you agree. The app now says so, names the source and shows the matching command for the console. It never agrees on your behalf. If a source was not available, the app now names it too.

- **Push for exploited vulnerabilities:** You can get a message when a vulnerability in a service or host is already used for attacks and an update that fixes it is waiting. It names the service, the CVE and the update. This works with ntfy and the iPhone app, but only with the expert view on. You turn it on under “Settings” > “Notifications”.

- **Tidy up the container:** In a new container, the mail server, cron and other things that the app does not need are turned off from the start. The console also signs out after 15 minutes without input. In an existing one, enter `undryx-tidy` in its console. It shows first what it would change.

#### Fixed

- **After an update that does not start:** The app goes back to the old version. In some cases, that version was not started again. This is fixed.
- **OS update without one source:** If only a package source was left out, the update now counts as done, with a yellow hint instead of a red error. In a schedule, the next containers are updated too, even if it is set to stop after an error.
- **Running time during an update:** Next to “Updating” it no longer says how long the container has been running. That looked like the duration of the update.
- **“Stop reporting this”:** After the click, the app now shows that the problem is no longer reported.
- **Flickering log:** The log of a running update no longer starts again every second. The logs of a service and of a task had the same problem.

#### Security

- **Stronger isolation of the app:** In its container, it can no longer start other programs, only reads its own files and only writes its own data. The update sets this up automatically.
- **SSH in new containers:** It stays off. If you turn it on, signing in only works with a key.
- **Text from containers:** Invisible characters that reverse the direction of text are removed. A container could use them to make its log look different from what it says.
- **ntfy server:** Addresses that lead to the container of Undryx Server itself, such as `localhost`, are no longer accepted. Addresses in your home network still work.
- **Malformed requests:** Requests that are too large or cannot be read now get a matching answer and no longer show up as errors in the log.

### Deutsch

Die Update Agents auf den Hosts brauchen kein Update.

#### Neu

- **Neuer Name:** ProxmoxManager heißt jetzt **Undryx Server**. Deine Daten, deine Anmeldung, die Adresse und das Zertifikat bleiben gleich. Die Befehle in der Konsole beginnen jetzt mit `undryx-`, zum Beispiel `undryx-passwort`, und die alten funktionieren weiter. Bei neuen Installationen tragen auch der Container, die Rolle und der Nutzer in Proxmox den neuen Namen. Bei bestehenden bleiben sie, wie sie sind. Das Projekt auf GitHub heißt jetzt `undryx-server`, die alte Adresse führt weiter dorthin. In deiner Authenticator-App heißt ein vorhandener Eintrag weiter ProxmoxManager und funktioniert wie bisher.

- **Neue Anmeldeseite und neues App-Symbol:** Die Seite zeigt den neuen Schriftzug von Undryx. Der orange Pfeil im x zeigt zurück, denn nach einem fehlgeschlagenen Update bekommst du den vorherigen Stand wieder. Das neue App-Symbol ist das Schild der iPhone-App. Auf dem Smartphone bleibt eventuell das alte, bis du Undryx Server vom Startbildschirm entfernst und neu hinzufügst.

- **Paketquelle braucht deine Zustimmung:** Hat eine Paketquelle in einem Container ihre Angaben geändert, nutzt `apt` sie erst wieder, wenn du zustimmst. Die App sagt das jetzt, nennt die Quelle und zeigt den passenden Befehl für die Konsole. Sie stimmt nie von sich aus zu. War eine Quelle nicht abrufbar, nennt die App jetzt auch ihren Namen.

- **Push bei ausgenutzten Lücken:** Du kannst dir melden lassen, wenn eine Lücke in einem Dienst oder Host schon für Angriffe genutzt wird und ein Update dagegen wartet. Die Nachricht nennt den Dienst, die CVE und das Update. Das ist mit ntfy und der iPhone-App möglich, aber nur mit eingeschalteter Profi-Ansicht. Einschalten kannst du es unter „Einstellungen“ > „Benachrichtigungen“.

- **Container aufräumen:** In einem neuen Container sind der Mailserver, Cron und anderes, was die App nicht braucht, von Anfang an abgeschaltet. Außerdem meldet sich die Konsole nach 15 Minuten ohne Eingabe ab. In einem bestehenden gibst du in der Konsole `undryx-aufraeumen` ein. Der Befehl zeigt zuerst, was er ändern würde.

#### Behoben

- **Nach einem Update, das nicht startet:** Die App kehrt zur alten Version zurück. In einigen Fällen wurde diese nicht wieder gestartet. Das ist behoben.
- **OS-Update ohne eine Quelle:** Wurde nur eine Paketquelle ausgelassen, gilt das Update jetzt als erledigt, mit gelbem Hinweis statt rotem Fehler. In einem Zeitplan geht es danach mit den nächsten Containern weiter, auch wenn er bei einem Fehler anhalten soll.
- **Laufzeit während eines Updates:** Neben „Wird aktualisiert“ steht nicht mehr, wie lange der Container schon läuft. Das sah aus wie die Dauer des Updates.
- **„Nicht mehr melden“:** Nach dem Klick zeigt die App jetzt, dass das Problem nicht mehr gemeldet wird.
- **Flackerndes Protokoll:** Das Protokoll eines laufenden Updates fängt nicht mehr jede Sekunde von vorn an. Das Log eines Dienstes und das Protokoll einer Aufgabe waren ebenfalls betroffen.

#### Sicherheit

- **App stärker abgeschottet:** In ihrem Container kann sie keine anderen Programme mehr starten, liest nur ihre eigenen Dateien und schreibt nur ihre eigenen Daten. Das Update richtet das automatisch ein.
- **SSH in neuen Containern:** Es bleibt aus. Schaltest du es ein, ist die Anmeldung nur mit einem Schlüssel möglich.
- **Texte aus Containern:** Unsichtbare Zeichen, die die Schreibrichtung umkehren, werden entfernt. Damit hätte ein Container sein Log anders aussehen lassen können, als es ist.
- **ntfy-Server:** Adressen, die zum Container von Undryx Server selbst führen, zum Beispiel `localhost`, nimmt die App nicht mehr an. Adressen im Heimnetz funktionieren weiterhin.
- **Fehlerhafte Anfragen:** Zu große oder unlesbare Anfragen bekommen jetzt eine passende Antwort und stehen nicht mehr als Fehler im Log.

## v1.4.0

### English

**Please update the Update Agent on every host after this update.** Only then do the new checks for crashed services and missing backup files and the corrected health check take effect. You find the command under “Settings” > “Update Agent”.

#### New

- **Interface for the iPhone app:** An app for the iPhone is in development, it is not in the App Store yet. It can now connect to ProxmoxManager, to view and control services, updates, backups and storage. It can also create, change and run schedules. It uses the same sign-in as the browser, including two-factor authentication. You find the iPhone under “Account” with your other devices and can sign it out there. If you do not use the app, you do not have to do anything.
- **Notifications in the iPhone app:** Messages can now also arrive directly in the app through Apple, in addition to ntfy. This needs a key from Apple, which you enter at the bottom of “Settings” under “iPhone app”. Your settings for ntfy stay as they are.
- **Security report:** “Settings” > “Security report” shows on a few pages what is open: waiting security updates, vulnerabilities, backups, Update Agents and the sign-in. You can save it as a PDF. With the expert view turned on, it lists every vulnerability with its CVE ID and score. The report contains no IP addresses and also says what the app does not know. It is an automatic snapshot, not an independent audit.
- **Disks without a backup:** Proxmox leaves extra disks of a container out of the backup unless “Backup” is ticked for them. ProxmoxManager now shows such disks for the service, and before an update with a backup.
- **Missing backup files:** The Update Agent now checks whether the backup files still exist. If the last ones were deleted, the service no longer counts as backed up, and the app tells you. If a storage cannot be reached, the app does not claim that a file is missing.
- **Crashed services:** After an update, the Update Agent now also checks whether a service in the container has crashed that was running before. The update then counts as failed, even if the address still responds, and the log names the service. It is not rolled back automatically in this case.
- **Vulnerabilities in well-known programs:** The expert view now also shows which vulnerabilities an update fixes for programs that do not come from Debian or Ubuntu, for example PHP, Node.js, Java, Apache, nginx, MariaDB, PostgreSQL, containerd and Caddy. If only the package is new and the program stays the same, it says so. For this, the name and version of these programs are sent to OSV.dev as well.
- **Vulnerabilities in the apps:** For updates of the apps themselves, for example Immich, Vaultwarden or Paperless-ngx, the expert view now also shows which vulnerabilities they fix. The data comes from the security advisories that each project publishes on GitHub. If a project has not published any, it says “unknown”. The security report lists these vulnerabilities as well.
- **More scores:** Many recent vulnerabilities are only rated with the newer CVSS 4. The expert view now shows their score too, instead of “unknown”.

#### Fixed

- **Health check after an update:** For a service with a self-signed HTTPS certificate, the Update Agent now also notices when it only responds with an error, for example 502. Until now it counted as working, and automatic rollback did not start. Such a service can now be rolled back for the first time, if you have turned that on in the schedule.
- **Sign-in on a slow connection:** A name that was entered before the page had fully loaded no longer disappears.
- **Narrow phones:** The top bar now fits on very small screens.
- **Progress bar in Safari:** While updates run, the ring at the tip of the bar now moves along properly.
- **Remembering the backup choice:** For a service, “Remember for this service” now saves right away. Until now it was only saved when an update was started.
- **Containers without snapshots:** If a disk of the container is on a storage that does not support snapshots, for example on NFS, “Snapshot” can no longer be chosen. The app suggests a backup instead, also in schedules. Until now the update failed.
- **No second update in the same container:** If the Update Agent is stopped during an update, the update can keep running in the container. The agent now notices this and does not start another one until it is done. The same applies if you started an update in the console.
- **Snapshots after an interruption:** If the Update Agent is stopped while it creates a snapshot, it now finds the snapshot again afterwards, and the app tidies it up like the others.
- **Rollback only once:** If the request for a rollback arrives twice, for example because of a poor connection, the service is now only rolled back once.
- **Switching off during an update:** A service can no longer be shut down in the moment in which its update is just starting.

### Deutsch

**Bitte aktualisiere nach diesem Update den Update Agent auf jedem Host.** Erst dann wirken die neuen Prüfungen auf abgestürzte Dienste und fehlende Backup-Dateien und der korrigierte Funktionscheck. Den Befehl findest du unter „Einstellungen“ > „Update Agent“.

#### Neu

- **Schnittstelle für die iPhone-App:** Eine App für das iPhone ist in Entwicklung und noch nicht im App Store. Sie kann sich jetzt mit ProxmoxManager verbinden und Dienste, Updates, Backups und Speicher anzeigen und steuern. Auch Zeitpläne lassen sich darin anlegen, ändern und sofort ausführen. Es gilt dieselbe Anmeldung wie im Browser, auch mit Zwei-Faktor. Das iPhone steht unter „Konto“ bei deinen anderen Geräten, dort kannst du es auch abmelden. Wer die App nicht nutzt, muss nichts tun.
- **Benachrichtigungen in der iPhone-App:** Meldungen können jetzt auch direkt über Apple in der App ankommen, zusätzlich zu ntfy. Dafür braucht es einen Schlüssel von Apple, den du ganz unten in den „Einstellungen“ bei „iPhone-App“ einträgst. Deine Einstellungen für ntfy bleiben erhalten.
- **Sicherheitsbericht:** „Einstellungen“ > „Sicherheitsbericht“ zeigt auf wenigen Seiten, was offen ist: wartende Sicherheitsupdates, Lücken, Backups, Update Agents und die Anmeldung. Du kannst ihn als PDF speichern. Mit der Profi-Ansicht steht jede Lücke mit CVE-ID und Score darin. IP-Adressen enthält der Bericht nicht, und er nennt auch, was die App nicht weiß. Er ist eine automatische Momentaufnahme und keine unabhängige Prüfung.
- **Platten ohne Backup:** Zusätzliche Platten eines Containers sichert Proxmox nur mit, wenn dort der Haken „Backup“ gesetzt ist. Solche Platten zeigt ProxmoxManager jetzt beim Dienst und vor einem Update mit Backup an.
- **Fehlende Backup-Dateien:** Der Update Agent prüft jetzt, ob die Backup-Dateien noch da sind. Wurden die letzten gelöscht, gilt der Dienst nicht mehr als gesichert, und die App meldet es. Ist ein Speicher nicht erreichbar, behauptet die App nicht, dass eine Datei fehlt.
- **Abgestürzte Dienste:** Nach einem Update prüft der Update Agent jetzt auch, ob im Container ein Dienst abgestürzt ist, der vorher lief. Das Update gilt dann als fehlgeschlagen, auch wenn die Adresse noch antwortet, und im Protokoll steht der Name. Automatisch zurückgerollt wird in diesem Fall nicht.
- **Lücken in bekannten Programmen:** Die Profi-Ansicht zeigt jetzt auch bei Programmen, die nicht von Debian oder Ubuntu kommen, welche Lücken ein Update schließt, zum Beispiel bei PHP, Node.js, Java, Apache, nginx, MariaDB, PostgreSQL, containerd und Caddy. Ist nur das Paket neu und das Programm gleich, steht das dabei. Dafür gehen auch Name und Version dieser Programme an OSV.dev.
- **Lücken in den Apps:** Auch bei den Updates der Apps selbst, zum Beispiel Immich, Vaultwarden oder Paperless-ngx, zeigt die Profi-Ansicht jetzt, welche Lücken sie schließen. Die Daten kommen aus den Sicherheitsmeldungen, die jedes Projekt auf GitHub veröffentlicht. Hat ein Projekt keine veröffentlicht, steht dort „unbekannt“. Auch der Sicherheitsbericht führt diese Lücken auf.
- **Mehr Scores:** Viele neue Lücken sind nur nach dem neueren CVSS 4 bewertet. Auch dafür zeigt die Profi-Ansicht jetzt den Score, statt „Score unbekannt“.

#### Behoben

- **Funktionscheck nach einem Update:** Bei einem Dienst mit selbst signiertem HTTPS-Zertifikat merkt der Update Agent jetzt auch, wenn er nur noch mit einem Fehler antwortet, zum Beispiel 502. Bisher galt er als funktionierend, und das automatische Zurückrollen startete nicht. Ein solcher Dienst kann jetzt zum ersten Mal zurückgerollt werden, wenn du das im Zeitplan eingeschaltet hast.
- **Anmeldung bei langsamer Verbindung:** Ein Name, der vor dem vollständigen Laden der Seite eingetragen wurde, verschwindet nicht mehr.
- **Schmale Handys:** Die Kopfzeile passt jetzt auch auf sehr kleine Bildschirme.
- **Fortschrittsbalken in Safari:** Während Updates laufen, wandert der Kreis an der Spitze des Balkens jetzt sauber mit.
- **Sicherung merken:** „Für diesen Dienst merken“ speichert jetzt sofort. Bisher wurde es erst gespeichert, wenn auch ein Update gestartet wurde.
- **Container ohne Snapshots:** Liegt eine Platte des Containers auf einem Speicher, der keine Snapshots kann, zum Beispiel auf NFS, lässt sich „Snapshot“ nicht mehr wählen. Die App schlägt stattdessen ein Backup vor, auch bei Zeitplänen. Bisher schlug das Update dann fehl.
- **Kein zweites Update im selben Container:** Wird der Update Agent während eines Updates beendet, kann das Update im Container weiterlaufen. Der Agent merkt das jetzt und startet so lange kein weiteres. Das gilt auch, wenn du ein Update in der Konsole gestartet hast.
- **Snapshots nach einer Unterbrechung:** Wird der Update Agent beendet, während er einen Snapshot anlegt, findet er ihn danach wieder, und die App räumt ihn wie die anderen auf.
- **Zurückrollen nur einmal:** Kommt der Auftrag zum Zurückrollen doppelt an, zum Beispiel bei schlechter Verbindung, wird der Dienst jetzt nur einmal zurückgerollt.
- **Ausschalten während eines Updates:** Ein Dienst lässt sich nicht mehr genau in dem Moment herunterfahren, in dem sein Update startet.

## v1.3.3

### English

The Update Agents on the hosts do not need an update.

#### New

- **Beta versions:** At the very bottom of “Settings” you can choose to get beta versions, to test new features before they are released. This is off by default. A beta is never installed automatically, and it is signed like every other release. There is no button to go back to an older version, so it is best to use a second container for testing.

### Deutsch

Die Update Agents auf den Hosts brauchen kein Update.

#### Neu

- **Beta-Versionen:** Unter „Einstellungen“ ganz unten kannst du Beta-Versionen einschalten und neue Funktionen vor der Veröffentlichung testen. Der Schalter ist am Anfang aus. Eine Beta wird nie automatisch installiert und ist signiert wie jedes andere Release. Zurück auf eine ältere Version geht es nicht per Klick, deshalb nimmst du zum Testen am besten einen zweiten Container.

## v1.3.2

### English

This version only changes texts. The Update Agents on the hosts do not need an update.

#### Changed

- **Clearer wording:** Texts in the app, in the messages to your phone and in the console are now more matter-of-fact. For example, “2 services need you” is now “2 services with problems”.
- **New names:** “Get rid of the browser warning” in the settings is now “Fix the browser warning”. “Please do it yourself” in the updates is now “Manual update needed”.

### Deutsch

Diese Version ändert nur Texte. Die Update Agents auf den Hosts brauchen kein Update.

#### Geändert

- **Sachlichere Texte:** Die Texte in der App, in den Nachrichten aufs Handy und in der Konsole sind jetzt sachlicher formuliert. Aus „2 Dienste brauchen dich“ wird zum Beispiel „2 Dienste mit Problemen“.
- **Neue Namen:** „Warnung im Browser loswerden“ in den Einstellungen heißt jetzt „Warnung im Browser beheben“. „Bitte selbst machen“ bei den Updates heißt jetzt „Manuelles Update nötig“.

## v1.3.1

### English

**Please update the Update Agent on every host after this update.** It contains a security fix that only takes effect then. You find the command under “Settings” > “Update Agent”.

#### New

- **What may the agent do?** Under “Settings” > “Update Agent”, a new button shows what the Update Agent does and with which commands, and which privileges the app's API key has in Proxmox.
- **Vulnerabilities of its own container:** The expert view now also shows the waiting packages in ProxmoxManager's own container and the vulnerabilities they fix.
- **List of components:** Every release now comes with a list of everything it is built from (SBOM, in the CycloneDX format). GitHub checks these components for known vulnerabilities every week.

#### Changed

- **Signing out automatically:** A device is signed out if you have not used the app on it for 7 days. Until now it was always 30 days, which is still the longest time. A page that only refreshes itself does not count as use.

#### Fixed

- **Update Agent:** Closes a security gap in app updates inside containers.
- **Updates:** Reloading the page after a finished run no longer causes an error in the background.

### Deutsch

**Bitte aktualisiere nach diesem Update den Update Agent auf jedem Host.** Er enthält eine Sicherheitskorrektur, die erst dann wirkt. Den Befehl findest du unter „Einstellungen“ > „Update Agent“.

#### Neu

- **Was darf der Agent?** Unter „Einstellungen“ > „Update Agent“ zeigt ein neuer Knopf, was der Update Agent tut und mit welchen Befehlen, und welche Rechte der API-Schlüssel der App in Proxmox hat.
- **Lücken des eigenen Containers:** Die Profi-Ansicht zeigt jetzt auch die wartenden Pakete im Container von ProxmoxManager und welche Sicherheitslücken sie schließen.
- **Liste der Bausteine:** Bei jedem Release liegt jetzt eine Liste von allem, woraus es gebaut ist (SBOM, im Format CycloneDX). GitHub prüft diese Bausteine jede Woche auf bekannte Lücken.

#### Geändert

- **Automatisch abmelden:** Ein Gerät wird abgemeldet, wenn du die App dort 7 Tage nicht benutzt hast. Bisher waren es immer 30 Tage, das bleibt die längste Zeit. Eine Seite, die sich nur selbst aktualisiert, zählt nicht als Benutzen.

#### Behoben

- **Update Agent:** Schließt eine Sicherheitslücke bei App-Updates in Containern.
- **Updates:** Lädst du die Seite nach einem fertigen Lauf neu, gibt es im Hintergrund keinen Fehler mehr.

## v1.3.0

### English

#### New

- **Two-factor sign-in:** After the password, the app can also ask for a code from your phone. It works with any authenticator app and is off at first. You turn it on in your account.
- **Account:** The person icon at the top right opens a page of its own. There you change your password, see where you are signed in, and sign out single devices or all others.
- **OS updates of ProxmoxManager itself:** “Updates” > “OS” now also shows how many packages are waiting in its own container, with the command to install them. You still install them yourself.
- **Signed releases:** Every release is now signed with a key that is not on GitHub. From this version on, the app only installs new versions with a valid signature, and the command for the Update Agent checks it too.

#### Changed

- **Update Agent:** Every host now gets a token of its own. The app no longer shows tokens, you copy them from the host straight into the console of the container. The new command there is `proxmoxmanager-agent`.
- **Signing out** has moved from the settings to your account.

#### Good to know

- If you come from v1.2.1, you do not have to update the Update Agent. Hosts that are already set up keep their token. To give each one its own, open “Settings” > “Update Agent”.
- If you turn on two-factor sign-in, keep the recovery codes somewhere other than your phone. If both are gone, `proxmoxmanager-password` in the console of the container turns it off.

### Deutsch

#### Neu

- **Zwei-Faktor-Anmeldung:** Nach dem Passwort kann die App noch nach einem Code vom Handy fragen. Das geht mit jeder Authenticator-App und ist am Anfang aus. Du schaltest es in deinem Konto ein.
- **Konto:** Das Personen-Symbol oben rechts öffnet eine eigene Seite. Dort änderst du dein Passwort, siehst, wo du angemeldet bist, und meldest einzelne oder alle anderen Geräte ab.
- **OS-Updates von ProxmoxManager selbst:** Unter „Updates“ > „OS“ steht jetzt auch, wie viele Pakete in seinem eigenen Container warten, mit dem Befehl zum Installieren. Installieren musst du sie weiter selbst.
- **Signierte Releases:** Jedes Release ist jetzt mit einem Schlüssel signiert, der nicht auf GitHub liegt. Ab dieser Version installiert die App nur noch neue Versionen mit gültiger Signatur, und der Befehl für den Update Agent prüft sie auch.

#### Geändert

- **Update Agent:** Jeder Host bekommt jetzt seinen eigenen Token. Die App zeigt keine Tokens mehr an, du kopierst sie vom Host direkt in die Konsole des Containers. Der neue Befehl dort heißt `proxmoxmanager-agent`.
- **Abmelden** ist von den Einstellungen ins Konto umgezogen.

#### Gut zu wissen

- Kommst du von v1.2.1, musst du den Update Agent nicht aktualisieren. Schon eingerichtete Hosts behalten ihren Token. Willst du jedem seinen eigenen geben, öffne „Einstellungen“ > „Update Agent“.
- Schaltest du die Zwei-Faktor-Anmeldung ein, bewahre die Wiederherstellungscodes nicht auf dem Handy auf. Ist beides weg, schaltet `proxmoxmanager-passwort` in der Konsole des Containers sie aus.

## v1.2.1

### English

#### New

- **Sign-ins in the log:** Successful and failed sign-ins and lockouts are now in the log of the container, with time and IP address but never with a password. To see them: `journalctl -u proxmoxmanager | grep -E 'Login|Locked'`

#### Changed

- **Update Agent:** If a command prints far too much, the agent now stops it and reports an error.
- **Installing the Update Agent:** The command now checks the checksum of the package before unpacking it.
- **New passwords:** `proxmoxmanager-password` refuses passwords that are very common. Your current password stays valid.
- Small improvements in how the app delivers its files.

#### Good to know

- **Please also update the Update Agent on every host.** You find the command under “Settings” > “Update Agent”.

### Deutsch

#### Neu

- **Anmeldungen im Log:** Erfolgreiche und falsche Anmeldungen und Sperren stehen jetzt im Log des Containers, mit Zeit und IP-Adresse, aber nie mit Passwort. So siehst du sie: `journalctl -u proxmoxmanager | grep -E 'Login|Locked'`

#### Geändert

- **Update Agent:** Gibt ein Befehl viel zu viel aus, bricht der Agent ihn jetzt ab und meldet einen Fehler.
- **Update Agent installieren:** Der Befehl prüft jetzt die Prüfsumme des Pakets, bevor er es auspackt.
- **Neue Passwörter:** `proxmoxmanager-passwort` lehnt sehr häufige Passwörter ab. Dein jetziges Passwort gilt weiter.
- Kleine Verbesserungen dabei, wie die App ihre Dateien ausliefert.

#### Gut zu wissen

- **Bitte aktualisiere auch den Update Agent auf jedem Host.** Den Befehl findest du unter „Einstellungen“ > „Update Agent“.

## v1.2.0

### English

#### New

- **Logos of the apps:** About 30 well-known apps such as Immich, Jellyfin and Grafana now show their logo everywhere. The others keep their icon, most of them now in color. If you chose an icon yourself, it stays.
- **Two new colors:** The dark design now also comes in blue and violet. The settings show a small preview of each color.
- **Messages on your phone:** You now see what will arrive before you turn them on. The setup has the links for Android too.
- **Get rid of the browser warning:** The settings now explain this for Windows and Android too.

#### Changed

- **Services and hosts:** Status, usage and buttons are together in one card, as on the overview. The charts now have colors and values.
- **Network:** This page now also has the card with the ring at the top. A duplicate IP is shown right in it.
- **The sign-in and error pages** now look like the rest of the app.
- **Schedules:** “New schedule” is now at the top, next to the title.
- **New app icon** with the ring from the app.
- **A little motion:** When you open a page, the ring fills and the pages fade into each other. With “Reduce motion” turned on in your system, neither happens.

#### Fixed

- On Windows and Linux, the search showed “⌘K”. It now says “Ctrl K”.
- On phones, the hint in the search field was cut off.
- If a host could not be reached, the page of a service said so in several places. Now it says so once at the top, with a tip.

#### Good to know

- If you come from v0.8.0 or newer, you do not have to update the Update Agent.
- On the iPhone, the old app icon stays. To get the new one, remove ProxmoxManager from the Home Screen and add it again.

### Deutsch

#### Neu

- **Logos der Apps:** Rund 30 bekannte Apps wie Immich, Jellyfin und Grafana zeigen jetzt überall ihr Logo. Die anderen behalten ihr Symbol, meist jetzt in Farbe. Hast du selbst ein Symbol gewählt, bleibt es.
- **Zwei neue Farben:** Das dunkle Design gibt es jetzt auch in Blau und Violett. In den Einstellungen siehst du jede Farbe als kleine Vorschau.
- **Nachrichten aufs Handy:** Schon vor dem Einschalten siehst du, was ankommt. Beim Einrichten stehen jetzt auch die Links für Android.
- **Warnung im Browser loswerden:** Die Einstellungen erklären das jetzt auch für Windows und Android.

#### Geändert

- **Dienst und Host:** Zustand, Auslastung und Knöpfe stehen zusammen in einer Karte, wie auf der Übersicht. Die Kurven haben jetzt Farbe und Werte.
- **Netzwerk:** Auch diese Seite hat jetzt oben die Karte mit Ring. Eine doppelte IP steht direkt darin.
- **Anmeldung und Fehlerseite** sehen jetzt aus wie der Rest der App.
- **Zeitpläne:** „Neuer Zeitplan“ steht jetzt oben neben dem Titel.
- **Neues App-Symbol** mit dem Ring aus der App.
- **Etwas Bewegung:** Beim Öffnen füllt sich der Ring, und die Seiten blenden kurz ineinander über. Mit „Bewegung reduzieren“ im System gibt es beides nicht.

#### Behoben

- Unter Windows und Linux zeigte die Suche „⌘K“. Jetzt steht dort „Strg K“.
- Auf dem Handy war der Hinweis im Suchfeld abgeschnitten.
- War ein Host nicht erreichbar, stand das beim Dienst an mehreren Stellen. Jetzt steht es einmal oben, mit einem Tipp.

#### Gut zu wissen

- Kommst du von v0.8.0 oder neuer, musst du den Update Agent nicht aktualisieren.
- Auf dem iPhone bleibt das alte App-Symbol. Das neue kommt, wenn du ProxmoxManager vom Home-Bildschirm entfernst und neu hinzufügst.

## v1.1.0

### English

#### New

- **ProxmoxManager speaks English:** the app, its messages and the logs of updates. It follows the language of your browser. You can also choose it under “Settings” > “Language”, for each device.
- **Language of notifications:** choose it under “Settings” > “Notifications”. If you already use them, they stay in German until you change it.
- **Installer in English and German:** It asks for the language first. The commands in the container then use the same one.
- **README and demo page** are now in English and German. The guides are still only in German.

#### Changed

- **“Update-Helfer” is now called “Update Agent”**, in every language. Only the name is new. Hosts that are already set up keep working.

#### Good to know

- If you update from an older version, the commands in the container stay in German. To change that, run `echo en > /etc/proxmoxmanager/language` in its console.

### Deutsch

#### Neu

- **ProxmoxManager spricht Englisch:** die App, ihre Meldungen und die Protokolle der Updates. Die Sprache richtet sich nach deinem Browser. Unter „Einstellungen“ > „Sprache“ kannst du sie auch selbst wählen, für jedes Gerät einzeln.
- **Sprache der Benachrichtigungen:** Du wählst sie unter „Einstellungen“ > „Benachrichtigungen“. Nutzt du sie schon, bleiben sie Deutsch, bis du es änderst.
- **Installer auf Deutsch und Englisch:** Er fragt zuerst nach der Sprache. Die Befehle im Container nutzen dann dieselbe.
- **README und Demo-Seite** gibt es jetzt auf Deutsch und Englisch. Die Anleitungen sind weiter nur auf Deutsch.

#### Geändert

- **Der „Update-Helfer“ heißt jetzt „Update Agent“**, in jeder Sprache. Nur der Name ist neu. Eingerichtete Hosts laufen weiter.

## v1.0.0

Die erste fertige Version. 🎉 Alles Wichtige läuft auf einem echten Cluster, zuletzt auch das automatische Zurückrollen: Läuft ein Dienst nach einem geplanten Update nicht mehr, kommt die alte Version von selbst zurück, wenn du das im Zeitplan einschaltest.

### Das kann ProxmoxManager

- **Übersicht:** was ausgefallen ist, wo ein Backup fehlt und wo der Speicher knapp wird
- **Updates:** Apps aus den Community Scripts und die Pakete von Debian und Ubuntu, mit Snapshot oder Backup davor
- **Sicherheitslücken:** welche CVEs ein OS-Update schließt und ob sie schon ausgenutzt werden
- **Zeitpläne:** Updates laufen von selbst, bei Fehlern auf Wunsch zurück
- **Benachrichtigungen:** Nachricht aufs iPhone, wenn etwas ausfällt oder ein Backup fehlschlägt

### Gut zu wissen

- Gegenüber v0.10.3 ändert sich in der App nichts.
- Kommst du von v0.8.0 oder neuer, musst du den Update-Helfer nicht aktualisieren.
- Fehler und Ideen kannst du jetzt auf GitHub über Formulare melden.

## v0.10.3

### Behoben

- **Gewolltes war in der Übersicht schwer abzustellen:** Der Schalter dafür war beim Dienst unter „Dienst anpassen“ versteckt. Jetzt steht er direkt an der Meldung: „Darf aus sein“ bei ausgeschalteten Diensten, „Kein Backup nötig“ bei fehlenden oder fehlgeschlagenen Backups. Betrifft die Meldung mehrere Dienste, wählst du aus, welche.
- Mit „Rückgängig“ nimmst du es gleich wieder zurück. In Proxmox ändert sich dadurch nichts.
- Auf sehr schmalen Handys war in der Übersicht das Feld „Speicher“ rechts angeschnitten.

## v0.10.2

### Geändert

- **„Updates“ und „Speicher“ im neuen Design:** Beide Seiten haben jetzt oben die leuchtende Karte mit Ring wie die anderen Seiten.
- **Updates:** Der Ring zeigt, bei wie vielen Diensten ein Update wartet. Die Liste zum Anhaken steht direkt in der Karte. Während eines Laufs leuchtet stattdessen der Lauf.
- **„Auswahl aufheben“** steht jetzt unten in der Leiste. Es geht auch, wenn nur einzelne Container angehakt sind.
- **Speicher:** Der Ring zeigt den vollsten Thin-Pool, daneben stehen freier Platz und Prognose.
- **Feine Linien statt Balken** für CPU, RAM und Speicher, auch auf den Seiten der Dienste und Hosts.

### Behoben

- In der Übersicht zählt beim Feld „Speicher“ jetzt auch, wie voll die Metadaten eines Thin-Pools sind.

## v0.10.1

### Geändert

- **Übersicht im neuen Design:** Oben ist jetzt dieselbe leuchtende Karte wie bei „Backups“ und „Aufgaben“, mit einem Ring für die laufenden Dienste. Was dich braucht, steht direkt darin.
- **Auf einen Blick:** Updates, Backups und der vollste Speicher stehen als kleine Felder in der Karte. Ein Klick führt auf die passende Seite.
- **Hosts:** CPU und RAM siehst du als feine Linien.
- Bei einem ausgefallenen Dienst ist das Symbol rot hinterlegt.

### Behoben

- Auf sehr schmalen Handys ließ sich die Übersicht zur Seite schieben.

## v0.10.0

### Neu

- **Seite „Aufgaben“ im neuen Design:** Oben steht, was gerade läuft und seit wann. Die Karte leuchtet gelb-orange, solange etwas läuft, und rot, wenn in den letzten 24 Stunden etwas fehlgeschlagen ist.
- **Grund direkt sichtbar:** Bei fehlgeschlagenen Aufgaben steht jetzt dabei, warum. Aufgeklappt siehst du auch die Originalmeldung von Proxmox.
- **Filter:** „Alle“, „Fehlgeschlagen“ und „Backups“.
- **Link zum Dienst** in jeder aufgeklappten Aufgabe, die zu einem Dienst gehört.

### Geändert

- **Backups in einer Zeile:** Der nächtliche Auftrag auf allen Hosts steht nur noch einmal da, mit der Zahl der Dienste. Aufgeklappt siehst du, was auf welchem Host geklappt hat und was nicht.
- Die Aufgaben sind nach Tagen sortiert.
- Das Protokoll einer laufenden Aufgabe lädt von selbst nach.
- „Letzte Aufgaben“ auf der Seite eines Dienstes nennt ebenfalls den Grund.

## v0.9.2

### Geändert

- **Mehr Platz auf dem Mac:** Alle Seiten sind jetzt so breit wie das Menü. Beim Wechseln springt nichts mehr.
- „Aktuell“ und „Ohne Backup gewollt“ stehen auf dem Mac zu dritt nebeneinander.
- Bei „Backups“ und „Zeitpläne“ leuchtet alles etwas schwächer.

### Behoben

- In schmaleren Fenstern sitzt „Suchen“ jetzt rechts und nicht mehr direkt neben dem Logo.

## v0.9.1

### Geändert

- **Verlauf der Zeitpläne im neuen Design:** Er leuchtet jetzt wie der Zeitstrahl bei den Backups. Die Karte hat die Farbe des letzten Laufs, und der nächste Termin pulsiert leicht.
- „Fehlgeschlagen“ hat ein kleines Kreuz und „Nicht gestartet“ einen gepunkteten Rand. So erkennst du sie nicht nur an der Farbe.

## v0.9.0

### Neu

- **Seite „Backups“ im neuen Design:** Ein Ring zeigt auf einen Blick, wie viele Dienste gesichert sind.
- **Zeitstrahl der letzten 14 Tage:** Tippe einen Tag an, dann siehst du, was geklappt hat, was fehlgeschlagen ist und warum.
- **Verlauf für jeden Dienst:** Ein Strich pro Tag. So fällt auch auf, wenn ein Backup nur ab und zu klappt.

### Geändert

- Dienste, die dich brauchen, stehen in einem eigenen Abschnitt ganz oben.
- „Ohne Backup gewollt“ und „Snapshots von Updates“ sind kürzer, die Erklärungen zur Ampel eingeklappt.

## v0.8.1

### Geändert

- **Snapshots von Updates** stehen jetzt unter „Backups“, unterhalb der Dienste. Tippe einen an, dann kommst du zum Dienst und kannst dort den Stand vor dem Update zurückholen.
- Die Seite „Updates“ ist dadurch kürzer. Am Löschen nach Ablauf der Tage ändert sich nichts.

## v0.8.0

**Wichtig:** Aktualisiere danach auf jedem Host den Update-Helfer. Den fertigen Befehl findest du unter „Einstellungen“ > „Update-Helfer“.

### Neu

- **Updates der Proxmox-Hosts:** Unter „Updates“ > „OS“ steht unter den Containern, wie viele Pakete auf jedem Host warten und ob ein neuer Kernel dabei ist. Aktualisieren musst du die Hosts selbst, eine kurze Anleitung mit Befehl steht darunter.
- **Neustart offen:** Du siehst, wenn ein neuer Kernel schon installiert ist, der Host aber noch mit dem alten läuft.
- **Sicherheitslücken der Hosts:** Mit der Profi-Ansicht siehst du auch hier, was das Update schließt. Für die Pakete von Proxmox selbst und den Kernel gibt es keine Daten.
- Antwortet die Enterprise-Quelle ohne Abo nicht, steht dabei, wie du sie umstellst.

## v0.7.0

**Wichtig:** Für dieses Update brauchst du noch einmal die Konsole. Ab dem nächsten geht es per Klick.

### Neu

- **ProxmoxManager per Klick aktualisieren:** Die App schaut einmal am Tag nach einer neuen Version. Gibt es eine, steht es auf der Startseite. „Update durchführen“ zeigt, was neu ist, und danach jeden Schritt.
- Muss danach auch der Update-Helfer aktualisiert werden, siehst du das vorher an einem orangen Ausrufezeichen.
- **Push bei neuer Version:** Unter „Einstellungen“ > „Benachrichtigungen“ kannst du „Neue Version von ProxmoxManager“ einschalten.
- Startet die neue Version nicht, kommt die alte wie bisher von selbst zurück.
- Unter „Einstellungen“ ganz unten steht die installierte Version. Dort kannst du auch sofort nachsehen lassen.

## v0.6.3

### Geändert

- **Verlauf der Zeitpläne:** Kleinere, schlichte Punkte wie bei den Diensten. Sie überschneiden sich nicht mehr.
- Konnte ein Zeitplan nicht loslegen, heißt das jetzt „Nicht gestartet“ statt „Ausgefallen“.

## v0.6.2

### Neu

- **Verlauf für jeden Zeitplan:** Eine Zeitachse zeigt, wann er lief, ob es geklappt hat und wann er wieder dran ist. Tippe einen Lauf an, dann siehst du jeden Container mit alter und neuer Version oder dem Grund, warum es nicht ging.
- Der Verlauf beginnt mit diesem Update. Von früher ist nur der jeweils letzte Lauf zu sehen, ohne die einzelnen Container.

## v0.6.1

### Geändert

- **Seite „Updates“ offener:** Alle Container sind sofort zu sehen, auch die aktuellen mit ihrer Version. Eingeklappt ist nur noch, wo keine Updates gehen.
- **Einstellungen:** „Anzeige auf diesem Gerät“ steht jetzt ganz oben. Dort findest du auch die „Profi-Ansicht“. Sie gilt nur noch für das Gerät, auf dem du sie einschaltest. Hattest du sie schon an, schalte sie dort einmal neu ein.
- Aktuelle Container haben in der Liste kein Kästchen mehr. Ein Tipp darauf öffnet den Dienst, dort geht ein Update weiterhin.

## v0.6.0

**Wichtig:** Aktualisiere danach auch die Update-Helfer, unter „Einstellungen“ > „Update-Helfer“. Ohne das zeigt die Profi-Ansicht nichts an.

### Neu

- **Profi-Ansicht für OS-Updates:** Zeigt pro Paket, welche Sicherheitslücken (CVE) ein Update schließt, mit Score und Link. Lücken, die schon ausgenutzt werden, sind markiert.
- Der Schalter steht unter „Updates“ > „OS“ und ist am Anfang aus. Ist er an, gehen Namen und Versionen der Pakete an OSV.dev.

### Behoben

- Nach dem Start von OS-Updates bleibt die Seite im Reiter „OS“.

## v0.5.1

### Geändert

- **Seite „Updates“ aufgeräumt:** Die Container mit Updates stehen jetzt ganz oben, alles andere ist eingeklappt.
- **Fortschritt bei laufenden Updates:** Ein Balken und die Schritte Prüfen, Sichern, Update und Funktionscheck zeigen, wo der Lauf gerade ist.
- Die Sicherung wählst du direkt rechts neben dem Container. „Für alle“ und „bei einem Fehler“ stehen unter „Optionen für diesen Lauf“.
- **Übersicht ruhiger:** Meldungen brauchen weniger Platz und lassen sich ganz antippen. Was läuft, hat nur noch einen grünen Punkt, damit Probleme mehr auffallen. Absichtlich ausgeschaltete Dienste sind eingeklappt.

## v0.5.0

### Neu

- **Automatisch zurückrollen:** Läuft ein Dienst nach einem geplanten Update nicht mehr, holt ProxmoxManager den Snapshot zurück und meldet es dir. Das schaltest du im Zeitplan ein, für Apps mit Snapshot.
- Eine Version, die zurückgerollt werden musste, überspringen die Zeitpläne. Die nächste probieren sie wieder.

### Geändert

- Zeitpläne mit „Wie beim Dienst“: Steht ein Dienst auf „Nichts“, läuft sein Update jetzt wirklich ohne Sicherung. Bisher gab es trotzdem einen Snapshot. Willst du einen, stell den Dienst auf „Snapshot“.
- Der Funktionscheck nach einem Update ist strenger: Der Dienst muss fünfmal hintereinander antworten und hat dafür 5 statt 2 Minuten Zeit.

**Wichtig:** Aktualisiere danach den Update-Helfer auf jedem Host. Die Befehle stehen unter „Einstellungen“ > „Update-Helfer“. Mit einem alten Helfer überspringt ein Zeitplan mit automatischem Zurückrollen die Container.

## v0.4.1

### Geändert

- **Zeitpläne** sind jetzt ein eigener Punkt im Hauptmenü. Die Seite „Updates“ ist dadurch aufgeräumter.
- **Einstellungen übersichtlicher:** vier Gruppen statt vieler einzelner Kästen, der Zustand steht direkt daneben.
- Grenzwerte speichern sich von selbst, sobald du das Feld verlässt.
- Die Anleitung gegen die Warnung im Browser klappt erst beim Antippen auf.

## v0.4.0

### Neu

- **Benachrichtigungen aufs iPhone:** ProxmoxManager meldet sich bei Ausfällen, Problemen mit Backups, vollem Speicher und fehlgeschlagenen Updates, auch unterwegs. Das läuft über die kostenlose App ntfy.
- Du wählst, was gemeldet wird, und kannst eine Ruhezeit einstellen. Jedes Problem meldet sich nur einmal.

### Geändert

- Die Startseite sagt jetzt „3 Dienste brauchen dich“ statt „3 Dinge“. Ist auch ein Host oder Speicher betroffen, steht dort „4 Probleme gefunden“.

Voreingestellt sind die Benachrichtigungen aus. Einrichten unter „Einstellungen“ > „Benachrichtigungen“.

## v0.3.1

### Neu

- **Token anzeigen:** Unter „Einstellungen“ > „Update-Helfer“ siehst du den Token nach Eingabe deines Passworts, für 30 Sekunden.

### Behoben

- **Update-Helfer neu installiert und danach „lehnt die App ab“:** Der Befehl holt den Token jetzt von einem Host, dessen Helfer läuft. Gibt es keinen, fragt er nach dem Token.
- Bei dieser Meldung steht nicht mehr, dass ein Auftrag vielleicht angekommen ist.

## v0.3.0

### Neu

- **Update-Helfer einrichten und aktualisieren:** Unter „Einstellungen“ > „Update-Helfer“ stehen für jeden Host im Cluster die fertigen Befehle zum Kopieren, mit den passenden IPs.
- Ist ein Update-Helfer veraltet, steht es auf der Startseite.

Den Update-Helfer auf jedem Host einmal aktualisieren. Die Befehle dafür zeigt schon die neue Version.

## v0.2.1

### Neu

- **Zeitpläne:** Du wählst jetzt pro Zeitplan, ob vorher ein Snapshot, ein Backup oder nichts gemacht wird. Vorhandene Zeitpläne nehmen weiter die Einstellung des jeweiligen Dienstes.

## v0.2.0

### Neu

- **OS-Updates:** Unter „Updates“ gibt es neben „Apps“ jetzt „OS“. Dort aktualisierst du die Pakete von Debian und Ubuntu in deinen Containern, einzeln oder mehrere nacheinander, mit Snapshot oder Backup davor. Das geht auch bei Containern, die nicht aus den Community Scripts stammen.
- Bei jedem Container steht, wie viele Pakete warten und wie viele davon Sicherheitsupdates sind.
- **Zeitpläne** gelten entweder für Apps oder für das OS. Vorhandene Zeitpläne bleiben App-Zeitpläne.
- Nach einem OS-Update startet der Container neu, wenn das nötig ist.

Dafür den Update-Helfer auf jedem Host aktualisieren.

## v0.1.2

### Behoben

- Die Neuinstallation des Update-Helfers blieb etwa zwei Minuten ohne Meldung stehen.

## v0.1.1

### Neu

- **Versionsvergleich für n8n, Open WebUI, Apache Tika und OpenProject.** Dafür den Update-Helfer auf jedem Host neu installieren.

### Behoben

- Bei Open WebUI wurde die Version von Ollama geprüft statt die von Open WebUI.

## v0.1.0

### Neu

- **Dunkles Design in Grün:** unter „Einstellungen“ > „Farben“ neben dem mit Orange wählbar.

## v0.0.9

### Neu

- **Seite „Netzwerk“:** alle Container und VMs nach Netz und VLAN sortiert, mit IP, Vergabe, Host und Bridge. Zu finden im Abschnitt „Netzwerk“ jedes Dienstes und Hosts und über die Suche.
- Suche nach Name, IP oder MAC-Adresse.
- Hinweis, wenn eine IP im selben Netz doppelt vergeben ist.

### Behoben

- Doppelter Punkt hinter der Dauer unter „Letzter Lauf“.

## v0.0.8

### Neu

- **Zeitpläne** für Updates: täglich, wöchentlich oder monatlich, für alle Container mit Updates oder nur bestimmte. Zu finden auf der Seite „Updates“.
- Geplante Updates laufen nie ohne Snapshot oder Backup. Laufen gerade andere Updates oder ein Backup, wartet der Zeitplan bis zu 2 Stunden.
- **Startseite** zeigt das Ergebnis des letzten geplanten Laufs und meldet ausgefallene Termine.

## v0.0.7

### Geändert

- Neue Container starten schlanker: SSH ist standardmäßig aus und lässt sich bei Bedarf einschalten, siehe `docs/installation.md`, Schritt 2.

## v0.0.6

### Neu

- **Root-Passwort:** Die Installation fragt danach, und die Konsole des neuen Containers verlangt es.
- **Nummer des Containers:** Enter nimmt die nächste freie im Cluster, oder du gibst eine eigene ein.

### Geändert

- Die Konsole neuer Container meldet dich nicht mehr automatisch an. Per SSH kommt root nur mit Schlüssel hinein.
- Vorhandene Container bleiben, wie sie sind. Umstellen: siehe `docs/installation.md`, Schritt 2.

## v0.0.5

### Neu

- **Backup-Ampel** auf der Seite jedes Dienstes: Grün heißt gesichert, Gelb zu alt oder keins gefunden, Rot fehlgeschlagen. Mit Zeitpunkt, Grund in Klartext und dem letzten Backup, das geklappt hat.
- **Seite „Backups“** mit allen Diensten, die schlimmsten zuerst.
- **Letzter Snapshot** mit Zeitpunkt, oder dass der letzte Versuch fehlgeschlagen ist.
- **Startseite** meldet fehlgeschlagene, fehlende und zu alte Backups. Mehrere Dienste stehen in einer Zeile. Auch ein Backup-Auftrag, der gar nicht erst beginnt, wird gemeldet.
- **Speicher-Prognose** auf der Seite „Speicher“, zum Beispiel „In etwa 6 Wochen voll“.
- **Einstellbar:** ab wie vielen Tagen ohne Backup die Ampel gelb wird (Standard 7), und pro Dienst „Braucht kein Backup“.

### Geändert

- Die Einstellungen sind jetzt das Zahnrad oben rechts.

### Behoben

- Die Seite eines Dienstes behauptete, die App könne nicht sehen, ob ein Backup gelungen ist. Sie liest das jetzt aus den Protokollen von Proxmox, ohne zusätzliche Rechte.

### Gut zu wissen

- Beim ersten Öffnen liest die App die Protokolle der letzten 90 Tage. So lange kann „Wird geprüft“ dastehen.
- Die Ampel ist mit Beispieldaten getestet, auf einem echten Proxmox noch nicht. Ob eine Backup-Datei später gelöscht wurde, kann sie nicht sehen.

## v0.0.4

### Behoben

- Das dunkle Design hatte einen leichten Grünstich. Jetzt ist es neutral grau.

## v0.0.3

### Neu

- Dunkles Design mit etwas Proxmox-Orange.
- Wo der Update-Befehl nicht geht, steht jetzt der Grund, zum Beispiel das fehlende Tag `community-script`.
- Bilder in der README.

## v0.0.2

### Behoben

- Die Installation brach auf dem Host mit „Permission denied“ ab.

## v0.0.1

Erste Version: Übersicht, Dienste steuern, Suche, Updates einzeln und für mehrere Container, Installation mit einem Befehl.
