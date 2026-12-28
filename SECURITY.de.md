# Sicherheit

[English](SECURITY.md) · **Deutsch**

Wie ProxmoxManager aufgebaut ist, was er darf und wie du ihn absicherst, steht unter [Sicherheit im Detail](docs/sicherheit.md).

## Eine Lücke melden

Bitte **nicht** als öffentliches Issue, sondern privat: [Lücke melden](https://github.com/rickifritti/ProxmoxManager/security/advisories/new). Du brauchst dafür ein Konto bei GitHub. Die Meldung ist nicht öffentlich.

Hilfreich sind:

- was passieren kann
- wie man es nachstellt
- deine Version von ProxmoxManager (steht unter „Einstellungen“ ganz unten)

Bitte schick keine echten Passwörter, Tokens oder Schlüssel mit.

ProxmoxManager ist ein Hobbyprojekt. Ich antworte so schnell ich kann, feste Fristen kann ich nicht versprechen. Bitte warte mit einer Veröffentlichung, bis es eine korrigierte Version gibt. Wenn du möchtest, nenne ich dich dort.

## Welche Versionen Korrekturen bekommen

Nur die [neueste Version](https://github.com/rickifritti/ProxmoxManager/releases/latest). Aktualisiere also zuerst und schau, ob das Problem noch da ist. Beta-Versionen sind nur zum Testen da. Korrekturen dafür kommen mit der nächsten Beta oder der fertigen Version.

## Wie schnell eine Korrektur kommt

ProxmoxManager besteht auch aus fremden Bausteinen: npm-Paketen, Node.js und Go. Einmal pro Woche prüft GitHub sie automatisch auf bekannte Lücken. Sobald es für einen Baustein eine korrigierte Version gibt, sind das die Ziele:

| Lücke | Release mit der Korrektur |
|---|---|
| Kritisch oder schon ausgenutzt | innerhalb von 7 Tagen |
| Hoch | innerhalb von 30 Tagen |
| Alles andere | mit dem nächsten normalen Release |

Dieselben Ziele gelten für Lücken in ProxmoxManager selbst. Es sind Ziele eines Hobbyprojekts, kein Versprechen.

Welche Bausteine in welcher Version dazugehören, steht bei jedem Release ab v1.3.1 in `proxmoxmanager-sbom.cdx.json`. Das ist eine Liste im Format [CycloneDX](https://cyclonedx.org), auch SBOM genannt. Darin stehen alle npm-Pakete, die beim Bauen dabei sind, auch die, von denen nichts in der fertigen App landet. Die Signatur des Releases gilt auch für diese Liste.

Lücken in Proxmox, Debian oder den Apps in deinen Containern melde bitte direkt dort.
