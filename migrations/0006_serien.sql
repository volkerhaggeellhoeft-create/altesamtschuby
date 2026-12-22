-- Raumverwaltung Altes Amt Schuby
-- Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
-- Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
-- Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
-- Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
-- des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
-- Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.

-- Schritt 3C: Serientermine (nur Gebäudemanager und Bürgermeisterin legen an, sofort freigegeben)

CREATE TABLE serie (
  id               INTEGER PRIMARY KEY,
  raum_id          INTEGER NOT NULL REFERENCES raum(id),
  verein_id        INTEGER REFERENCES verein(id),
  bucher_id        INTEGER REFERENCES person(id),        -- Ansprechperson (freiwillig)
  titel            TEXT NOT NULL,
  beschreibung     TEXT NOT NULL DEFAULT '',
  oeffentlich      INTEGER NOT NULL DEFAULT 1 CHECK (oeffentlich IN (0, 1)),
  beginn           TEXT NOT NULL CHECK (beginn GLOB '[0-2][0-9]:[0-5][0-9]'),
  ende             TEXT NOT NULL CHECK (ende GLOB '[0-2][0-9]:[0-5][0-9]'),
  rhythmus         TEXT NOT NULL CHECK (rhythmus IN ('woechentlich', 'vierzehntaegig', 'monatlich')),
  wochentag        INTEGER NOT NULL CHECK (wochentag BETWEEN 0 AND 6),   -- 0 = Sonntag
  monatswoche      INTEGER CHECK (monatswoche IS NULL OR monatswoche BETWEEN 1 AND 5), -- 5 = letzter im Monat
  start_datum      TEXT NOT NULL,
  end_datum        TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'aktiv' CHECK (status IN ('aktiv', 'abgesagt')),
  angelegt_von     INTEGER NOT NULL REFERENCES person(id),
  erstellt_am      TEXT NOT NULL DEFAULT (datetime('now')),
  geaendert_am     TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (beginn < ende),
  CHECK (start_datum <= end_datum)
);
CREATE INDEX idx_termin_serie ON termin(serie_id);
