# Mitmachen

Schön, dass du helfen willst! *English is fine too.*

## Fehler oder Idee

[Neues Issue](https://github.com/rickifritti/ProxmoxManager/issues/new/choose) öffnen und das passende Formular ausfüllen. Sicherheitslücken bitte [privat melden](SECURITY.de.md).

## Code ändern

1. **Erst fragen:** Bei allem, was größer als ein Tippfehler ist, öffne zuerst ein Issue. So machst du dir keine Arbeit, die am Ende nicht passt.
2. **Repo forken** und einen eigenen Branch anlegen.
3. **Demo starten:** Du brauchst nur Node.js 24, keinen Proxmox.

   ```sh
   cd app
   npm install
   npm run demo
   ```

   Dann <http://localhost:3000> öffnen, Name und Passwort sind `demo`.
4. **Testen**, in `app/`:

   ```sh
   npm run check && npm run lint && npm test
   ```

   Hast du die Oberfläche geändert, auch die Browser-Tests. Beim Update Agent (Go) in `helper/`: `go vet ./... && go test -race ./...`
5. **Pull Request** öffnen und kurz beschreiben, was sich ändert. Bei der Oberfläche hilft ein Screenshot.

Aufbau des Projekts, alle Befehle und die Browser-Tests: [Entwicklung](docs/entwicklung.md).

## Darauf kommt es an

- **Einfach bleiben:** Die App soll auch jemand verstehen, der Proxmox nur nebenbei benutzt.
- **Texte in der App:** Deutsch, kurz und ohne Fachwörter. Kommentare im Code sind Englisch.
- **Design:** Neues soll aussehen wie der Rest, hell und dunkel, am Computer und am Handy.
- **Nur Demo-Daten:** keine echten IPs, Namen oder Tokens in Code, Tests und Screenshots.

Ich mache das in meiner Freizeit, eine Antwort kann also etwas dauern. Dein Beitrag steht unter der [MIT-Lizenz](LICENSE) wie der Rest.
