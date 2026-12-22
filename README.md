# Heimnetz

Web-Oberfläche für einen Proxmox-Cluster im Heimnetz. Stand: Etappe 2, ansehen und steuern.

## Demo auf dem MacBook

Braucht Node.js 24, aber keinen Proxmox.

```sh
cd app
npm install
npm run demo
```

Dann <http://localhost:3000> öffnen. Name `demo`, Passwort `demo`. Oben lässt sich zwischen vier Beispielfällen wechseln.

`npm run demo:lan` macht die Demo im Heimnetz sichtbar, zum Beispiel für das iPhone. Nur zum Ansehen benutzen: Jeder im Netz kann sich anmelden, und die Verbindung ist nicht verschlüsselt.

## Befehle in `app/`

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklung im Demo-Modus mit sofortiger Aktualisierung |
| `npm run check` | Typprüfung |
| `npm run lint` | Linter |
| `npm test` | Unit-Tests |
| `npm run build && npm run test:e2e` | Browser-Tests, einmalig vorher `npx playwright install webkit` |
| `npm start` | Echter Betrieb, siehe [Installation](docs/installation.md) |
