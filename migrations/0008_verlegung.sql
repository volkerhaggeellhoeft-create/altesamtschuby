-- Raumverwaltung Altes Amt Schuby
-- Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
-- Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
-- Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
-- Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
-- des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
-- Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.

-- Schritt 3C: Termine verlegen.
-- Die Gemeinde verlegt direkt; Bucher stellen einen Verlegungswunsch, der freigegeben werden muss.
-- Bis zur Freigabe bleibt der alte Termin gültig.

CREATE TABLE verlegung (
  id               INTEGER PRIMARY KEY,
  termin_id        INTEGER NOT NULL REFERENCES termin(id),
  raum_id          INTEGER NOT NULL REFERENCES raum(id),
  datum            TEXT    NOT NULL CHECK (datum GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  beginn           TEXT    NOT NULL CHECK (beginn GLOB '[0-2][0-9]:[0-5][0-9]'),
  ende             TEXT    NOT NULL CHECK (ende GLOB '[0-2][0-9]:[0-5][0-9]'),
  nachricht        TEXT    NOT NULL DEFAULT '',
  status           TEXT    NOT NULL DEFAULT 'offen' CHECK (status IN ('offen', 'freigegeben', 'abgelehnt', 'zurueckgezogen')),
  ablehnungsgrund  TEXT    NOT NULL DEFAULT '',
  angefragt_von    INTEGER NOT NULL REFERENCES person(id),
  entschieden_von  INTEGER REFERENCES person(id),
  entschieden_am   TEXT,
  erstellt_am      TEXT    NOT NULL DEFAULT (datetime('now')),
  CHECK (beginn < ende)
);
CREATE INDEX idx_verlegung_termin ON verlegung(termin_id, status);
-- Höchstens ein offener Wunsch je Termin
CREATE UNIQUE INDEX idx_verlegung_offen ON verlegung(termin_id) WHERE status = 'offen';

-- Zähler für Kalenderdateien: jede Verlegung erhöht ihn, damit Kalender den Eintrag aktualisieren
ALTER TABLE termin ADD COLUMN ics_sequenz INTEGER NOT NULL DEFAULT 0;
