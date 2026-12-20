# Anleitung: Raumverwaltung auf Cloudflare bringen

Stand Schritt 2 (Datenbank und Pflegetool), 20.12.2026. Die Anleitung braucht keine Vorkenntnisse. Alle Befehle werden in einem Terminal (Windows: „Eingabeaufforderung“ oder „PowerShell“, Mac: „Terminal“) im entpackten Ordner `raumverwaltung` eingegeben.

## Einmalig vorbereiten

1. **Node.js installieren:** von [nodejs.org](https://nodejs.org) die Version „LTS“ herunterladen und installieren.
2. **Ordner entpacken:** `raumverwaltung-schritt2.zip` entpacken, z. B. nach `Dokumente\raumverwaltung`.
3. **Terminal im Ordner öffnen** und Werkzeuge laden:
   ```
   npm install
   ```
4. **Bei Cloudflare anmelden** (öffnet den Browser, dort „Allow“ klicken):
   ```
   npx wrangler login
   ```

## Datenbank anlegen

5. Datenbank erstellen:
   ```
   npx wrangler d1 create raumverwaltung
   ```
   Cloudflare zeigt danach eine Zeile `database_id = "…"`. Diese ID kopieren.
6. Die Datei `wrangler.toml` mit einem Texteditor öffnen und bei `database_id` den Text `HIER-DIE-DATENBANK-ID-EINTRAGEN` durch die kopierte ID ersetzen. Speichern.
7. Tabellen, Rollen, Rechte und die 14 Vereine anlegen:
   ```
   npm run db:cloudflare
   ```
   Am Ende stehen drei grüne Haken.

## Ersteinrichtung freischalten und veröffentlichen

8. Einen geheimen Einrichtungsschlüssel festlegen (ein langes, beliebiges Wort, nur für Sie):
   ```
   npx wrangler secret put EINRICHTUNG_SCHLUESSEL
   ```
   Das Terminal fragt nach dem Wert. Eingeben und Enter.
9. Veröffentlichen:
   ```
   npm run veroeffentlichen
   ```
   Am Ende steht die Adresse, z. B. `https://raumverwaltung-altes-amt.<ihr-name>.workers.dev`.

## Ersten Administrator anlegen

10. Im Browser öffnen: `https://<adresse>/einrichtung?schluessel=<ihr-einrichtungsschluessel>`
11. Name, E-Mail und Passwort eingeben. Die Seite zeigt danach Ihre **Zugangskennung**. Ab jetzt ist die Einrichtungsseite gesperrt.
12. Unter **Anmelden** mit Kennung und Passwort anmelden. Im **Pflegetool** können Sie jetzt:
    - Gebäude und Räume erfassen (mit Barrierefreiheit und Besonderheiten),
    - Vereine und ihre Ansprechpersonen prüfen und ergänzen,
    - Catering-Kontakte anlegen,
    - Gebäudemanager und Bürgermeisterin unter **Personen und Rollen** anlegen. Danach „Einladungslink erzeugen“ und den Link persönlich weitergeben (Mailversand kommt in Schritt 3).
    - Nutzungsregeln und Rauminformationen unter **Einstellungen und Texte** eintragen.

## Bitte direkt nach dem ersten Veröffentlichen prüfen

- **Anmeldung funktioniert:** Im kostenlosen Tarif hat jeder Aufruf nur 10 ms Rechenzeit. Das sichere Verschlüsseln des Passworts braucht viel davon. Wenn die Anmeldung mit einer Fehlerseite abbricht, bitte melden; dann passe ich die Verschlüsselung an.
- **Testsystem-Band:** Oben steht ein gelbes Band „Testsystem“. Für den echten Betrieb in `wrangler.toml` `UMGEBUNG = "produktion"` setzen und erneut `npm run veroeffentlichen`.

## Später ändern

- Neue Programmversion: Ordner ersetzen (die `wrangler.toml` mit Ihrer Datenbank-ID behalten), dann `npm run db:cloudflare` und `npm run veroeffentlichen`.
- Eigene Domain: kommt in Schritt 4.

## Lokal ausprobieren (optional)

```
npm run db:lokal
npm run lokal
```
Dann `http://localhost:8787` öffnen. Für die Ersteinrichtung lokal eine Datei `.dev.vars` mit der Zeile `EINRICHTUNG_SCHLUESSEL=test` anlegen.
