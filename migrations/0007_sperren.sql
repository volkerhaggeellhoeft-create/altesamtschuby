-- Raumverwaltung Altes Amt Schuby
-- Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
-- Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
-- Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
-- Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
-- des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
-- Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.

-- Schritt 3C: Raumsperren (z. B. Renovierung, Schaden, eigene Nutzung der Gemeinde).
-- Eine Sperre gilt für einen oder mehrere Räume von "von_datum von_zeit" bis "bis_datum bis_zeit".
-- bis_zeit '24:00' heißt: bis Ende des Tages.

CREATE TABLE sperre (
  id            INTEGER PRIMARY KEY,
  grund         TEXT    NOT NULL DEFAULT '',
  oeffentlich   INTEGER NOT NULL DEFAULT 0 CHECK (oeffentlich IN (0, 1)),   -- Grund für Bürger sichtbar?
  von_datum     TEXT    NOT NULL CHECK (von_datum GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  von_zeit      TEXT    NOT NULL CHECK (von_zeit GLOB '[0-2][0-9]:[0-5][0-9]'),
  bis_datum     TEXT    NOT NULL CHECK (bis_datum GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  bis_zeit      TEXT    NOT NULL CHECK (bis_zeit GLOB '[0-2][0-9]:[0-5][0-9]'),
  status        TEXT    NOT NULL DEFAULT 'aktiv' CHECK (status IN ('aktiv', 'aufgehoben')),
  angelegt_von  INTEGER NOT NULL REFERENCES person(id),
  erstellt_am   TEXT    NOT NULL DEFAULT (datetime('now')),
  geaendert_am  TEXT    NOT NULL DEFAULT (datetime('now')),
  CHECK (von_datum || ' ' || von_zeit < bis_datum || ' ' || bis_zeit)
);

CREATE TABLE sperre_raum (
  sperre_id  INTEGER NOT NULL REFERENCES sperre(id),
  raum_id    INTEGER NOT NULL REFERENCES raum(id),
  PRIMARY KEY (sperre_id, raum_id)
);
CREATE INDEX idx_sperre_raum_raum ON sperre_raum(raum_id);

-- Welche Sperre hat einen Termin abgesagt oder abgelehnt (zur Nachvollziehbarkeit)
ALTER TABLE termin ADD COLUMN sperre_id INTEGER REFERENCES sperre(id);

-- Sicherheitsnetz: In einem gesperrten Zeitraum entstehen keine Anfragen oder Freigaben.
CREATE TRIGGER termin_nicht_gesperrt_insert
BEFORE INSERT ON termin WHEN NEW.status IN ('geplant', 'belegt')
BEGIN
  SELECT RAISE(ABORT, 'GESPERRT') FROM sperre s JOIN sperre_raum sr ON sr.sperre_id = s.id
   WHERE sr.raum_id = NEW.raum_id AND s.status = 'aktiv'
     AND NEW.datum || ' ' || NEW.ende > s.von_datum || ' ' || s.von_zeit
     AND NEW.datum || ' ' || NEW.beginn < s.bis_datum || ' ' || s.bis_zeit;
END;
CREATE TRIGGER termin_nicht_gesperrt_update
BEFORE UPDATE OF status, raum_id, datum, beginn, ende ON termin WHEN NEW.status IN ('geplant', 'belegt')
BEGIN
  SELECT RAISE(ABORT, 'GESPERRT') FROM sperre s JOIN sperre_raum sr ON sr.sperre_id = s.id
   WHERE sr.raum_id = NEW.raum_id AND s.status = 'aktiv'
     AND NEW.datum || ' ' || NEW.ende > s.von_datum || ' ' || s.von_zeit
     AND NEW.datum || ' ' || NEW.beginn < s.bis_datum || ' ' || s.bis_zeit;
END;
