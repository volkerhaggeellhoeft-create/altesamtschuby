-- Raumverwaltung Altes Amt Schuby
-- Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
-- Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
-- Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
-- Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
-- des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
-- Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.

-- Zähler gegen massenhafte Anfragen bei Anmeldung, Zugangsantrag und „Passwort vergessen“ (src/lib/begrenzung.js).
-- Gespeichert wird nur ein Hash aus Art und Internetadresse oder Konto, nie die Adresse selbst.
-- Abgelaufene Zähler löscht der Zehn-Minuten-Lauf.
CREATE TABLE anfrage_zaehler (
  schluessel  TEXT PRIMARY KEY,
  anzahl      INTEGER NOT NULL,
  laeuft_ab   TEXT NOT NULL
);
CREATE INDEX idx_anfrage_zaehler_ablauf ON anfrage_zaehler (laeuft_ab);
