<!--
Raumverwaltung Altes Amt Schuby
Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
-->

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
- HTTPS-Pflicht (HSTS, ein Jahr) für alle Seiten (`src/index.js`) und festen Dateien (`public/_headers`); unverschlüsselte Aufrufe werden auf HTTPS umgeleitet
- Begrenzung massenhafter Anfragen, siehe unten
- Nichts wird gelöscht, nur deaktiviert

## Getestet (lokal, 20.12.2026)

Ersteinrichtung (nur mit Schlüssel, nur einmal), Anmelden/Abmelden, Fehlversuch-Sperre, Pflichtfelder und Formularfehler,
CSRF-Abweisung, Raum/Kontakt/Person anlegen, Einladungslink einmalig, Rechte (Bürgermeisterin ohne Pflegerechte: 403),
letzter Administrator kann nicht entfernt werden, Protokoll.
Nicht lokal prüfbar: Datenleck-Prüfung (Netz im Testsystem gesperrt, greift auf Cloudflare), 10-ms-Grenze im Gratistarif.

## Schritt 3 Teil A (Registrieren, Buchen, Freigeben, Übersicht)

- `/registrieren`: Antrag mit Rauminformationen, Nutzungsregeln und Datenschutz (Pflichthaken), E-Mail-Bestätigung per Link (48 Stunden).
- `/freigaben`: Gebäudemanager bewertet, Bürgermeisterin entscheidet endgültig. Ihre Zustimmung legt das Konto (Rolle Bucher) an, ihre Ablehnung ist endgültig. Neue Vereinsnamen werden dabei in die Vereinsliste übernommen.
- `/buchen`, `/meine-termine`: Anfrage mit Raum, Zeit, öffentlich ja/nein, Catering-Auswahl und Kontakt. Jede Anfrage ist zunächst „geplant“.
- Freigabe: Gebäudemanager oder Bürgermeisterin geben frei oder lehnen mit Begründung ab. Bei Kollision kann der Gebäudemanager an die Bürgermeisterin übergeben. Wird eine von mehreren kollidierenden Anfragen freigegeben, werden die anderen automatisch abgelehnt. Die Datenbank verhindert doppelt belegte Räume.
- `/`: öffentliche Übersicht (Tag, Woche, Liste), „Als Nächstes“, Termindetails `/termin/ID` und Kalenderdatei `/termin/ID/kalender.ics`. `/raeume` zeigt alle Räume mit Ausstattung und Barrierefreiheit, nur nach Anmeldung.
- Mails sind vorbereitet (`src/lib/mail.js`), der Versand über Gmail folgt in Teil B. Bis dahin zeigt das Testsystem Links direkt an.

Lokal getestet: Buchung mit Prüfungen (Vergangenheit, Nutzungszeit, Pflichtfelder, CSRF), Rechte (Bucher ohne Freigabeseite), Kollision mit Übergabe an die Bürgermeisterin und automatischer Ablehnung, Sichtbarkeit (geplant blass, nicht öffentlich nur „Gebucht“, geplant und nicht öffentlich unsichtbar), Kalenderdatei mit Sommer- und Winterzeit, Registrierung mit Doppelfreigabe bis zur ersten Anmeldung, endgültige Ablehnung.

## Schritt 3 Teil B (Mails, Newsletter, Erinnerungen)

- Versand über Gmail mit App-Passwort (SMTP über TLS, Port 465), siehe `ANLEITUNG-CLOUDFLARE.md`. Code: `src/lib/smtp.js`, `mime.js`, `vorlagen.js`, `mail.js`.
- Alle Mails im Kacheldesign (HTML und Text), bei Terminen mit Kalenderdatei. Catering-Anfragen mit Antwortadresse der anfragenden Person und Kopie an sie; bei Absage bekommt der Anbieter eine Absage.
- Fehlgeschlagene Mails landen im Mailausgang (`mail_ausgang`) und werden alle 10 Minuten erneut versucht.
- Newsletter `/newsletter` mit Bestätigungslink und Ein-Klick-Abmeldung (Adresse wird gelöscht). Wer keine Newsletter-Mail zur Hand hat, fordert den Link unter `/newsletter/abbestellen` an (Migration `0011_newsletter_abbestellen.sql`). Wer sich noch einmal anmeldet, bekommt eine Mail „Sie sind bereits angemeldet“; die Seite selbst verrät nie, ob eine Adresse angemeldet ist. Dieselbe Mail geht höchstens alle 5 Minuten an dieselbe Adresse. Täglich eine Sammelmail mit neuen öffentlichen Veranstaltungen.
- Täglich (05:00 UTC): Erinnerung an offene Anfragen, Erinnerung an Termine, Newsletter, Aufräumen (unbestätigte Anmeldungen, alte Mails, abgelaufene Links).

Lokal getestet mit einem Test-Mailserver: Passwort vergessen, Newsletter mit Bestätigung und Abmeldung, neue Anfrage an Gebäudemanager und Bürgermeisterin, Freigabe mit Kalenderdatei, Catering-Anfrage mit Antwortadresse und Kopie, täglicher Lauf, Wiederholung nach Ausfall des Mailservers. Der echte Versand über Gmail lässt sich erst auf Cloudflare prüfen.

## Handy-App (Android und iPhone)

Die Webseite ist zugleich eine installierbare App (PWA). Dieselbe Datenbank, dieselben Konten und Rechte, kein zweiter Code.

- `src/seiten/geraet.js` erzeugt `/app.webmanifest` (Name, Farben, Symbole der App) und die Offline-Seite `/offline`. Die Symbole liegen in `public/symbole/`. Die Symbole stammen aus `public/wappen.png` (208 × 226 Pixel) und sollten neu erzeugt werden, sobald eine größere Originaldatei vorliegt.
- `public/app.js` Menüknopf am Handy, Installationsknopf, Anmeldung des Service Workers. `public/sw.js` speichert nur feste Dateien und die Offline-Seite, nie Termine oder angemeldete Seiten. Ändert sich `public/offline.html`, in `sw.js` den Namen `altes-amt-1` hochzählen.
- Name: Arbeitstitel „Treffpunkt Schuby“, unter dem Symbol „Treffpunkt“. Beides ist im Pflegetool einstellbar, siehe „Namen und Bezeichnungen“. Das Gebäude heißt weiter „Altes Amt Schuby“.
- `/app` Anleitung zum Installieren.
- Start am Handy (erkannt an „Mobi“ in der Browserkennung): Die Übersicht beginnt mit dem heutigen Tag. Steht heute nichts mehr an, zeigt sie den nächsten Tag mit Veranstaltungen (bis 120 Tage voraus) und einen Hinweis. Lag die installierte App über 30 Minuten im Hintergrund, beginnt sie wieder so. Am Computer bleibt es beim heutigen Tag.
- Gestaltung am Handy (bis 720 Pixel Breite): untere Leiste mit den wichtigsten Zielen je Rolle (`leiste` in `src/lib/html.js`), alles Weitere unter „Mehr“, Datumsleiste und Terminkarten. Am Computer bleibt die Ansicht unverändert.
- Zielsysteme: alle Versionen mit Sicherheitsupdates, Stand 22.12.2026 Android 14 bis 17 und iOS 18, 26 und 27. Ältere Systeme werden nicht gesperrt.
- Die installierte App hängt an der Internetadresse. Zieht die Seite auf eine eigene Domain um, muss die App dort neu installiert werden.

Lokal getestet mit Chromium in Handygröße (320 und 412 Pixel breit) für alle Rollen: Installierbarkeit, Menü, Anfrage und Freigabe, Offline-Seite, Inhalt des Speichers. Nicht getestet: echte Geräte und Safari auf dem iPhone.

## Schritt 3 Teil C: Serientermine

- Menüpunkt „Serientermine“ nur für Gebäudemanager und Bürgermeisterin (Recht `termin.serie`), Migration `0006_serien.sql`.
- Rhythmus: jede Woche, alle 14 Tage oder jeden 1./2./3./4./letzten Wochentag im Monat; höchstens 12 Monate.
- Vorschau mit Häkchen: gesetzliche Feiertage in Schleswig-Holstein sind abgewählt, schon vergebene Tage werden rot gezeigt und ausgelassen. Liegt eine offene Anfrage vor, steht ein Hinweis da; sie kann danach unter „Freigaben“ nur noch abgelehnt werden.
- Serien sind sofort freigegeben. Die Ansprechperson bekommt eine Mail mit allen Terminen als Kalenderdatei und sieht sie unter „Meine Termine“ (Marke „Serie“), wo sie einzelne Tage absagen kann.
- Gemeinde: einzelne Tage absagen, Titel/Beschreibung/Verein/Ansprechperson/Öffentlich für alle kommenden Termine ändern, ganze Serie absagen (Mail mit Absage-Kalenderdatei).
- In der Übersicht tragen Serientermine das Zeichen ↻ (Vorlesetext „Serientermin“). Nur der erste Termin einer Serie kommt in den Newsletter; Erinnerungsmails gibt es für Serientermine nicht.
- Lokal getestet: Vorschau, Feiertag (Karfreitag), Kollision, Fehlermeldungen, Anlegen, Ändern, Tag/Serie absagen durch Gemeinde und Bucher, Mails und Kalenderdateien (auch Sommerzeit), Bucher erhält 403 auf /serien.

## Schritt 3 Teil C: Raumsperren

- Menüpunkt „Raumsperren“ für Gebäudemanager und Bürgermeisterin (Recht `termin.verlegen`), Migration `0007_sperren.sql`.
- Eine Sperre gilt für einen oder mehrere Räume, von Tag/Uhrzeit bis Tag/Uhrzeit; ohne Uhrzeit gilt der ganze Tag. Grund freiwillig, wahlweise öffentlich.
- Liegen Buchungen im Zeitraum, zeigt eine Rückfrage alle betroffenen Termine. Erst nach Bestätigung werden freigegebene Termine abgesagt (Mail mit Absage-Kalenderdatei an den Bucher, Absage an bereits angefragte Caterer) und offene Anfragen abgelehnt (Mail mit Grund).
- Beim Buchen, bei Serien (Vorschau) und bei Freigaben ist ein gesperrter Zeitraum nicht wählbar; ein Datenbank-Trigger („GESPERRT“) sichert das zusätzlich ab.
- Übersicht: rot gestreifte Einträge „Gesperrt“ (mit Grund nur, wenn öffentlich), Legende ergänzt. Sperren lassen sich aufheben; abgesagte Termine bleiben abgesagt.
- Lokal getestet: Pflichtfelder, Rückfrage, Absage/Ablehnung mit Mails, Raum ohne Sperre unberührt, Buchung im Sperrzeitraum abgewiesen, Serienvorschau markiert Sperre, Trigger, Aufheben, Teilsperre ohne Betroffene, Bucher erhält 403.

## Gebäude- und Raumauswahl in der Übersicht

- Gebäude (ab zwei Gebäuden) und Raum (ab zwei Räumen, sonst „Alle Räume“) stehen in einer eigenen Zeile über Datum und Ansicht. Nach der Auswahl tauscht `public/app.js` die mit `data-ansicht` markierten Bereiche aus (Räume, Termine, „Als Nächstes“, Datums- und Ansichtslinks), ohne die Seite neu zu laden. Tag und Ansicht bleiben erhalten, ein neues Gebäude beginnt mit „Alle Räume“. „Als Nächstes“ gilt immer für das ganze Gebäude.
- Ohne JavaScript erscheint neben der Auswahl der Knopf „Anzeigen“. Schlägt der Abruf fehl, wird die Seite normal aufgerufen.
- „Zurück zur Übersicht“ auf der Terminseite führt zum Gebäude des Termins.
- Lokal getestet mit Chromium (1280, 412 und 320 Pixel): Tag, Woche, Liste, Gebäude ohne Räume, schnelles Umschalten, Zurück, Abruffehler, ohne JavaScript.

## Schritt 3 Teil C: Termine verlegen

- Migration `0008_verlegung.sql` (Tabelle `verlegung`, Spalte `termin.ics_sequenz`).
- Gebäudemanager und Bürgermeisterin verlegen freigegebene Termine direkt (Knopf „Termin verlegen“ auf der Terminseite, „Verlegen“ je Tag in der Serienansicht): anderer Tag, andere Uhrzeit oder anderer Raum. Vergebene oder gesperrte Zeiten sind nicht möglich, nichts wird verdrängt.
- Bucher stellen unter „Meine Termine“ einen Verlegungswunsch (mit Nachricht). Der alte Termin bleibt gültig, bis Gebäudemanager oder Bürgermeisterin den Wunsch unter „Freigaben“ freigeben oder mit Begründung ablehnen. Wünsche lassen sich zurückziehen.
- Mails: Bucher mit neuer Zeit und Kalenderdatei (gleiche UID, höhere SEQUENCE, aktualisiert den Kalendereintrag), bereits angefragte Caterer, Gemeinde bei neuem Wunsch, Bucher bei Ablehnung. Kein Newsletter für verlegte Termine; die Erinnerung wird für den neuen Tag neu verschickt (außer bei Serien).
- Lokal getestet: Wunsch auf vergebene Zeit abgewiesen, Wunsch freigegeben (Mails, SEQUENCE 1), Ablehnung ohne/mit Begründung, direkte Verlegung in anderen Raum, Kollisionshinweis für offene Anfrage, Rechte (403 bzw. Umleitung bei fremdem Termin).

## Schritt 3 Teil C: Zusatzmaterial

- Migration `0009_material.sql` (Tabellen `material`, `termin_material`, Einstellung `material_tagesliste`).
- Der Administrator pflegt im Pflegetool unter „Zusatzmaterial“ je Gebäude Bezeichnung, Stückzahl und Beschreibung.
- Bucher geben beim Anfragen die Stückzahl an. Freigegebene Termine belegen Material; was zur gewählten Zeit vergeben ist, lässt sich nicht wählen. Bei der Freigabe wird erneut geprüft; reicht das Material nicht, ist „Freigeben“ gesperrt, bis Gebäudemanager oder Bürgermeisterin das Material ändern („ändern“ auf der Terminseite und in der Freigabe).
- Material steht auf der Terminseite (intern), unter „Meine Termine“ und in den Mails an Bucher und Gemeinde (nicht in Catering-Mails). Morgens geht eine Tagesliste des bereitzustellenden Materials an Gebäudemanager und Bürgermeisterin.
- Beim Verlegen geht das Material mit; reicht es zur neuen Zeit nicht, gibt es einen Hinweis. Serientermine haben kein Zusatzmaterial.
- Lokal getestet: Auswahl beim Anfragen, Überbuchung abgewiesen, Freigabe mit Material, Freigabe bei Engpass gesperrt, Material ändern, Tagesliste im Morgenlauf, Pflegeseite, Bucher erhält 403 beim Ändern.

## Schritt 3 Teil C: Statistik

- Menüpunkt „Statistik“ nur intern für Administrator, Gebäudemanager und Bürgermeisterin (Recht `termin.alle_lesen`), ohne Migration.
- Zeitraum frei wählbar (Vorgaben: dieser/letzter Monat, dieses/letztes Jahr, höchstens drei Jahre), optional ein Gebäude.
- Inhalt: Kennzahlen, Veranstaltungen und Stunden je Monat (mit Balken), je Raum mit Auslastung (gebuchte an nutzbaren Stunden), je Verein, Anfragen und Vorgänge (freigegeben, offen, abgelehnt, abgesagt, Serien, Verlegungswünsche), Zusatzmaterial.
- Jede Tabelle als CSV für Excel (Semikolon, Dezimalkomma, UTF-8 mit BOM, Schutz gegen Formeln in Zellen).
- Menüpunkte „Serientermine“ und „Raumsperren“ heißen im Menü kurz „Serien“ und „Sperren“, damit die Leiste am Computer in eine Zeile passt.
- Lokal getestet: Zahlen gegen Testdaten, alle CSV-Dateien, Bucher 403, ohne Anmeldung Umleitung, Darstellung Computer und Handy.

## Namen und Bezeichnungen

- Name der Anwendung, Gemeinde, Ort, Hauptgebäude, Amtsbezeichnung (z. B. Bürgermeisterin) und Dachverband der Vereine stehen in der Tabelle `einstellung` (Schlüssel `gemeinde_…`, Migration `0015_gemeinde.sql`) und sind im Pflegetool unter „Einstellungen und Texte“ änderbar. Startwerte sind die für Schuby.
- Code: `src/lib/gemeinde.js`. `gemeindeLaden` liest die Werte zu Beginn jedes Aufrufs und jedes zeitgesteuerten Laufs, die Texte verwenden `G` (z. B. `G.bm.dativ` für „der Bürgermeisterin“). `G` nur innerhalb von Funktionen lesen, nicht beim Laden eines Moduls.
- Neue Texte dürfen diese Namen nicht fest enthalten.
- Wappen und App-Symbole sind noch feste Dateien in `public/`.
- `scripts/alte-dateien.mjs` löscht vor jedem Veröffentlichen `public/app.webmanifest` und `public/offline.html` aus früheren Versionen. Blieben sie liegen, würden sie die erzeugten Seiten verdecken.

## Veranstaltungsübersicht

- Migration `0010_veranstaltungen.sql` (Tabelle `veranstaltung`, Rechte `veranstaltung.eintragen` und `veranstaltung.verwalten`). Code: `src/lib/veranstaltungen.js`, `src/seiten/veranstaltungen.js`.
- `/veranstaltungen` (öffentlich): kommende Veranstaltungen nach Monaten, Filter nach Veranstalter und Ort. Enthält freigegebene öffentliche Raumtermine aller Gebäude und die Veranstaltungen der Vereine an anderen Orten. Von einer Serie steht nur der nächste Termin mit Hinweis auf die weiteren Tage in der Liste.
- Bucher mit Verein tragen Veranstaltungen ihres Vereins mit freiem Ort ein, ändern und entfernen sie; das gilt für alle Konten desselben Vereins. Sie sind ohne Freigabe sofort sichtbar.
- Gebäudemanager und Bürgermeisterin können für alle Vereine eintragen, ändern und entfernen. Entfernen sie den Eintrag eines Vereins, ist eine Begründung Pflicht; sie geht per Mail an die Person, die eingetragen hat.
- Neue Einträge kommen in den täglichen Newsletter. In der Statistik zählen sie nicht mit, sie belegen keinen Raum.
- Die bisherige Übersicht heißt im Menü „Raumbelegung“ (am Handy „Belegung“), „Raumbuchung beantragen“ heißt „Zugang beantragen“. „Räume“ steht am Handy unter „Mehr“, nur für Angemeldete.
- Lokal getestet: Pflichtfelder, Rechte je Rolle und fremder Verein, nicht öffentliche und geplante Termine bleiben verborgen, Filter mit und ohne Neuladen, Kalenderdatei mit und ohne Ende, Newsletter, Mail beim Entfernen, Darstellung bei 320, 360 und 1280 Pixeln.

## Regeln für „Zugang beantragen“

- Migration `0012_antragsregeln.sql` (sechs Einträge in `einstellung`), Code: `src/lib/antragsregeln.js`. Änderbar im Pflegetool unter „Einstellungen und Texte“.
- Pflicht sind immer Name, Anschrift und E-Mail-Adresse. Einstellbar: mindestens eine Telefonnummer, Veranstaltungsgrund, Verein (bei „Nein“ auch Privatpersonen).
- Adresse schon bekannt: Die Seite antwortet immer gleich, nur die Mail an diese Adresse sagt, was los ist (Konto vorhanden, Antrag in Bearbeitung, Konto ohne Passwort: neuer Link). Noch nicht bestätigt: Angaben werden ersetzt, der Link kommt erneut. Je Adresse höchstens eine Mail in fünf Minuten (Migration `0014_antrag_hinweis.sql`; `0013` gehört zu PR 14).
- Neue Vereine (nicht in der Liste): erlaubt ja/nein, Entscheidung durch die Bürgermeisterin allein ja/nein. Steht der eingetippte Name schon in der Liste, gilt der Antrag für diesen Verein.
- Mail an den Ortskulturring, sobald die E-Mail-Adresse des Antragstellers bestätigt ist: Vereinsname, Veranstaltungsgrund, Name, Telefon und E-Mail-Adresse, keine Anschrift. Formular und Datenschutzseite weisen darauf hin. Ohne hinterlegte Adresse geht keine Mail raus.

## Begrenzung massenhafter Anfragen

- Migration `0013_anfrage_begrenzung.sql` (Tabelle `anfrage_zaehler`), Code und Höchstzahlen: `src/lib/begrenzung.js`.
- Je Internetadresse: 20 Anmeldeversuche in 15 Minuten, 10 vollständige Zugangsanträge und 10 Anfragen „Passwort vergessen“ je Stunde. Danach erscheint „Zu viele Anfragen“ (Status 429). Bei IPv6 zählt das /64-Netz.
- Je Konto höchstens 3 Rücksetzmails je Stunde. Die Antwort auf der Seite bleibt dabei gleich, damit niemand erkennt, ob es das Konto gibt.
- Gespeichert wird nur ein Hash der Internetadresse. Der Zehn-Minuten-Lauf löscht abgelaufene Zähler, sie bestehen also höchstens gut eine Stunde.
- Fehlt die Tabelle, weil die Migration noch nicht eingespielt ist, wird nicht begrenzt; Anmeldung und Anträge funktionieren weiter.
- Lokal getestet: alle Grenzen, richtiges Passwort von anderer Adresse, IPv6, Ablauf, Aufräumen, fehlende Tabelle, HSTS auf Seiten, Dateien, Umleitungen und Fehlerseite. Die Umleitung auf HTTPS ist nur am Programm geprüft, nicht auf Cloudflare.
