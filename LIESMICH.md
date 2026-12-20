# Raumverwaltung Altes Amt Schuby

Cloudflare Worker (JavaScript ohne Framework) mit D1-Datenbank. Geschenk an die Gemeinde Schuby zur Einweihung am 20.03.2027.

## Stand: Schritt 2 – Datenbank und Pflegetool

- `migrations/` Datenbank: 0001 Tabellen, 0002 Rollen/Rechte/Einstellungen, 0003 Vereine (aus `scripts/vereine-daten.js`, erzeugt mit `npm run vereine`)
- `src/index.js` Seitenaufteilung
- `src/lib/` Sicherheit (PBKDF2-Passwörter, Sitzungen, CSRF), HTML-Bausteine, Mail (Schritt 3)
- `src/seiten/konto.js` Anmelden, Passwort festlegen/zurücksetzen, Ersteinrichtung
- `src/seiten/pflege.js` Pflegetool: Gebäude, Räume, Vereine, Ansprechpersonen, Kontakte (Catering), Personen und Rollen, Einstellungen, Protokoll
- `public/` Gestaltung, Wappen, Schriften (selbst gehostet)

Inbetriebnahme: siehe `ANLEITUNG-CLOUDFLARE.md`.

## Sicherheit

- Passwörter nur als PBKDF2-SHA256-Hash (100.000 Wiederholungen, Salz je Passwort), Prüfung gegen bekannte Datenlecks (k-Anonymität)
- Sitzungs-Cookie HttpOnly, Secure, SameSite=Lax; in der Datenbank nur der Hash
- CSRF-Schutz für alle Formulare im Pflegetool, strenge Content-Security-Policy ohne Inline-Code
- Sperre nach 5 Fehlversuchen für 15 Minuten; Änderungsprotokoll für alle Stammdaten
- Nichts wird gelöscht, nur deaktiviert

## Getestet (lokal, 20.12.2026)

Ersteinrichtung (nur mit Schlüssel, nur einmal), Anmelden/Abmelden, Fehlversuch-Sperre, Pflichtfelder und Formularfehler,
CSRF-Abweisung, Raum/Kontakt/Person anlegen, Einladungslink einmalig, Rechte (Bürgermeisterin ohne Pflegerechte: 403),
letzter Administrator kann nicht entfernt werden, Protokoll.
Nicht lokal prüfbar: Datenleck-Prüfung (Netz im Testsystem gesperrt, greift auf Cloudflare), 10-ms-Grenze im Gratistarif.
