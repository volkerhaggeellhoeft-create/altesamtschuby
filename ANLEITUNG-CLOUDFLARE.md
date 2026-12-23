<!--
Raumverwaltung Altes Amt Schuby
Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
-->

# Anleitung: Raumverwaltung auf Cloudflare bringen

Stand Schritt 3 Teil B (mit Mailversand über Gmail), 20.12.2026. Die Anleitung braucht keine Vorkenntnisse. Alle Befehle werden in einem Terminal (Windows: „Eingabeaufforderung“ oder „PowerShell“, Mac: „Terminal“) im entpackten Ordner `raumverwaltung` eingegeben.

## Einmalig vorbereiten

1. **Node.js installieren:** von [nodejs.org](https://nodejs.org) die Version „LTS“ herunterladen und installieren.
2. **Ordner entpacken:** die ZIP-Datei der Raumverwaltung entpacken, z. B. nach `Dokumente\raumverwaltung`.
3. **Terminal im Ordner öffnen** und Werkzeuge laden. Node.js selbst starten Sie nicht; es arbeitet im Hintergrund, sobald Sie im Terminal `npm` oder `npx` eingeben. Wichtig ist nur, dass das Terminal im richtigen Ordner steht, also dort, wo die Datei `package.json` liegt:
   - **Windows:** den Ordner im Explorer öffnen, oben in die Adresszeile klicken, `cmd` eintippen und Enter drücken. (Oder mit der rechten Maustaste in den Ordner klicken und „Im Terminal öffnen“ wählen.)
   - **Mac:** im Finder mit der rechten Maustaste auf den Ordner klicken und „Neues Terminal beim Ordner“ wählen.
   - Zur Kontrolle `dir` (Windows) bzw. `ls` (Mac) eingeben. In der Liste muss `package.json` stehen.

   Dann eingeben:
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
   Am Ende steht bei jeder Datei ein grüner Haken.

## Ersteinrichtung freischalten und veröffentlichen

8. Einen geheimen Einrichtungsschlüssel festlegen (ein langes, beliebiges Wort, nur für Sie):
   ```
   npx wrangler secret put EINRICHTUNG_SCHLUESSEL
   ```
   Das Terminal fragt nach dem Wert. Eingeben und Enter.
9. Mailversand einrichten (Abschnitt „Mailversand über Gmail“ unten). Das geht auch später; bis dahin verschickt die Seite keine Mails.
10. Veröffentlichen:
   ```
   npm run veroeffentlichen
   ```
   Am Ende steht die Adresse, z. B. `https://raumverwaltung-altes-amt.<ihr-name>.workers.dev`.

## Ersten Administrator anlegen

11. Im Browser öffnen: `https://<adresse>/einrichtung?schluessel=<ihr-einrichtungsschluessel>`
12. Name, E-Mail und Passwort eingeben. Die Seite zeigt danach Ihre **Zugangskennung**. Ab jetzt ist die Einrichtungsseite gesperrt.
13. Unter **Anmelden** mit Kennung und Passwort anmelden. Im **Pflegetool** können Sie jetzt:
    - Gebäude und Räume erfassen (mit Barrierefreiheit und Besonderheiten),
    - Vereine und ihre Ansprechpersonen prüfen und ergänzen,
    - Catering-Kontakte anlegen,
    - Gebäudemanager und Bürgermeisterin unter **Personen und Rollen** anlegen. Danach „Einladungslink erzeugen“. Ist der Mailversand eingerichtet, geht der Link per Mail raus, sonst zeigt die Seite ihn zum persönlichen Weitergeben an.
    - Nutzungsregeln und Rauminformationen unter **Einstellungen und Texte** eintragen.

## Mailversand über Gmail

Die Seite verschickt Mails über das Konto **treffpunktschuby@gmail.com**. Dafür braucht sie ein **App-Passwort**. Das ist ein eigenes Passwort nur für die Raumverwaltung; das normale Gmail-Passwort bleibt geheim.

1. Im Browser mit **treffpunktschuby@gmail.com** bei Google anmelden.
2. Unter [myaccount.google.com/security](https://myaccount.google.com/security) die **Bestätigung in zwei Schritten** einschalten (zum Beispiel mit Ihrem Handy). Ohne sie gibt es keine App-Passwörter.
3. [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords) öffnen. Als Namen `Raumverwaltung` eingeben und **Erstellen** klicken.
4. Google zeigt ein Passwort aus 16 Buchstaben, **nur einmal**. Gleich weiter zu Schritt 5, nicht irgendwo abspeichern.
5. Im Terminal im Ordner der Raumverwaltung:
   ```
   npx wrangler secret put SMTP_PASSWORT
   ```
   Das App-Passwort eingeben (die Leerzeichen dürfen weg) und Enter. Cloudflare speichert es verschlüsselt.
6. In `wrangler.toml` bei `BASIS_URL` die Adresse der Seite eintragen, zum Beispiel `BASIS_URL = "https://raumverwaltung-altes-amt.<ihr-name>.workers.dev"` (später die eigene Domain). Sie wird für die Links in den zeitgesteuerten Mails gebraucht.
7. `npm run veroeffentlichen`.
8. Test: Unter **Passwort vergessen** die eigene Kennung eingeben. Nach kurzer Zeit kommt die Mail an.

Gut zu wissen:
- **Wird das Gmail-Passwort geändert, löscht Google alle App-Passwörter.** Dann Schritte 3 bis 5 wiederholen.
- Gmail erlaubt etwa 500 Mails am Tag. Der Newsletter geht deshalb einmal täglich gesammelt raus, nicht bei jedem Termin.
- Kann eine Mail nicht sofort verschickt werden, versucht die Seite es alle 10 Minuten erneut (bis zu 5 Mal).
- Zeitgesteuert laufen: alle 10 Minuten der Mailausgang, täglich um 6 Uhr (Sommerzeit 7 Uhr) Erinnerungen an offene Anfragen, Erinnerungen an Termine und der Newsletter. Die Fristen stehen im Pflegetool unter **Einstellungen und Texte**.

## Automatisch veröffentlichen aus GitHub (empfohlen)

Statt jede neue Version von Hand zu veröffentlichen, kann Cloudflare sie selbst aus dem GitHub-Repository holen. Das ist kostenlos (bis 3.000 Bauminuten im Monat; ein Durchlauf dauert etwa eine Minute).

**Zwei Zweige:** Im Repository gibt es den Zweig `main` (dort landen alle Änderungen während der Entwicklung) und den Zweig `produktion`. Cloudflare veröffentlicht nur, was im Zweig `produktion` steht. So geht nichts versehentlich live, und Sie entscheiden, wann ein neuer Stand übernommen wird.

Einmalig einrichten (erst nach den Schritten 1 bis 13 oben, die Seite läuft also schon):

1. **Datenbank-ID ins Repository bringen.** Cloudflare liest die Einstellungen aus der Datei `wrangler.toml` im Repository. Darin muss Ihre `database_id` stehen, außerdem `BASIS_URL` und später `UMGEBUNG = "produktion"`. Die ID ist kein Geheimnis. Am einfachsten schicken Sie mir die ID, dann trage ich sie ein. Oder Sie öffnen auf GitHub die Datei `wrangler.toml`, klicken auf das Stift-Symbol, ersetzen `HIER-DIE-DATENBANK-ID-EINTRAGEN` und klicken auf **Commit changes**.
2. Im [Cloudflare-Dashboard](https://dash.cloudflare.com) links **Workers & Pages** öffnen und die Raumverwaltung (`raumverwaltung-altes-amt`) anklicken.
3. Oben **Settings** (Einstellungen), dann den Bereich **Builds** suchen und **Connect** klicken.
4. **GitHub** wählen. Beim ersten Mal fragt GitHub, ob Cloudflare zugreifen darf. Dort **Only select repositories** wählen, `altesamtschuby` auswählen und bestätigen.
5. In den Einstellungen eintragen:
   - **Git repository:** `altesamtschuby`
   - **Git branch:** `produktion`
   - **Build command:** leer lassen
   - **Deploy command:** `npm run cloudflare:automatisch` (legt neue Datenbank-Tabellen an und veröffentlicht dann)
   - **Root directory:** leer lassen
   - **API token:** „Create new token“ (Cloudflare legt ihn selbst an)
6. Speichern. Geheimnisse wie `SMTP_PASSWORT` und `EINRICHTUNG_SCHLUESSEL` bleiben wie bisher bei Cloudflare gespeichert und kommen nie ins Repository.

**Einen neuen Stand live schalten:**

1. Auf GitHub das Repository öffnen, oben **Pull requests** und dann **New pull request** klicken.
2. Links **base: produktion**, rechts **compare: main** wählen. GitHub zeigt die Änderungen.
3. **Create pull request**, danach **Merge pull request** und **Confirm merge** klicken.
4. Cloudflare baut und veröffentlicht automatisch. Unter **Workers & Pages → Raumverwaltung → Deployments** sehen Sie nach etwa einer Minute einen grünen Haken.

**Wenn der Durchlauf rot wird:** Auf den Eintrag klicken und das Protokoll ansehen. Steht dort ein Fehler zu `d1 migrations` und Berechtigung, fehlt dem automatisch angelegten Schlüssel das Recht für die Datenbank. Dann unter [dash.cloudflare.com/profile/api-tokens](https://dash.cloudflare.com/profile/api-tokens) einen Schlüssel mit der Vorlage **Edit Cloudflare Workers** anlegen, zusätzlich das Recht **D1: Edit** hinzufügen und ihn in Schritt 5 statt „Create new token“ auswählen. Im Zweifel schicken Sie mir das Protokoll.

## Bitte direkt nach dem ersten Veröffentlichen prüfen

- **Anmeldung funktioniert:** Im kostenlosen Tarif hat jeder Aufruf nur 10 ms Rechenzeit. Das sichere Verschlüsseln des Passworts braucht viel davon. Wenn die Anmeldung mit einer Fehlerseite abbricht, bitte melden; dann passe ich die Verschlüsselung an.
- **Testsystem-Band:** Oben steht ein gelbes Band „Testsystem“. Für den echten Betrieb in `wrangler.toml` `UMGEBUNG = "produktion"` setzen und erneut `npm run veroeffentlichen`.

## Später ändern

- Neue Programmversion ohne GitHub-Automatik: Ordner ersetzen (die `wrangler.toml` mit Ihrer Datenbank-ID behalten), dann `npm run db:cloudflare` und `npm run veroeffentlichen`.
- Eigene Domain: kommt in Schritt 4.

## Lokal ausprobieren (optional)

```
npm run db:lokal
npm run lokal
```
Dann `http://localhost:8787` öffnen. Für die Ersteinrichtung lokal eine Datei `.dev.vars` mit der Zeile `EINRICHTUNG_SCHLUESSEL=test` anlegen. Ohne `SMTP_PASSWORT` in dieser Datei verschickt die lokale Version keine Mails und zeigt die Links direkt an.
