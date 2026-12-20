-- Raumverwaltung Altes Amt Schuby
-- Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
-- Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
-- Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
-- Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
-- des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
-- Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.

-- Schritt 3A: Registrierungen, Termine, Catering-Anfragen

CREATE TABLE registrierung (
  id                      INTEGER PRIMARY KEY,
  vorname                 TEXT NOT NULL,
  nachname                TEXT NOT NULL,
  strasse                 TEXT NOT NULL DEFAULT '',
  plz                     TEXT NOT NULL DEFAULT '',
  ort                     TEXT NOT NULL DEFAULT '',
  telefon_festnetz        TEXT NOT NULL DEFAULT '',
  telefon_handy           TEXT NOT NULL DEFAULT '',
  email                   TEXT NOT NULL COLLATE NOCASE,
  verein_id               INTEGER REFERENCES verein(id),
  verein_name_frei        TEXT NOT NULL DEFAULT '',     -- falls der Verein noch nicht in der Liste steht
  zweck                   TEXT NOT NULL DEFAULT '',
  regeln_bestaetigt_am    TEXT NOT NULL,
  datenschutz_bestaetigt_am TEXT NOT NULL,
  email_token_hash        TEXT,
  email_bestaetigt_am     TEXT,
  status                  TEXT NOT NULL DEFAULT 'email_offen'
                          CHECK (status IN ('email_offen', 'offen', 'angenommen', 'abgelehnt')),
  gm_entscheidung         TEXT NOT NULL DEFAULT 'offen' CHECK (gm_entscheidung IN ('offen', 'zugestimmt', 'abgelehnt')),
  gm_grund                TEXT NOT NULL DEFAULT '',
  gm_person_id            INTEGER REFERENCES person(id),
  gm_am                   TEXT,
  bm_entscheidung         TEXT NOT NULL DEFAULT 'offen' CHECK (bm_entscheidung IN ('offen', 'zugestimmt', 'abgelehnt')),
  bm_grund                TEXT NOT NULL DEFAULT '',
  bm_person_id            INTEGER REFERENCES person(id),
  bm_am                   TEXT,
  person_id               INTEGER REFERENCES person(id),  -- angelegtes Konto
  erstellt_am             TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_registrierung_status ON registrierung(status);

CREATE TABLE termin (
  id                  INTEGER PRIMARY KEY,
  raum_id             INTEGER NOT NULL REFERENCES raum(id),
  titel               TEXT NOT NULL,
  beschreibung        TEXT NOT NULL DEFAULT '',
  datum               TEXT NOT NULL CHECK (datum GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  beginn              TEXT NOT NULL CHECK (beginn GLOB '[0-2][0-9]:[0-5][0-9]'),
  ende                TEXT NOT NULL CHECK (ende GLOB '[0-2][0-9]:[0-5][0-9]'),
  oeffentlich         INTEGER NOT NULL DEFAULT 1 CHECK (oeffentlich IN (0, 1)),
  status              TEXT NOT NULL DEFAULT 'geplant' CHECK (status IN ('geplant', 'belegt', 'abgelehnt', 'abgesagt')),
  bucher_id           INTEGER NOT NULL REFERENCES person(id),
  verein_id           INTEGER REFERENCES verein(id),
  kontakt_name        TEXT NOT NULL DEFAULT '',          -- Kontaktdaten für Rückfragen (z. B. Catering)
  kontakt_telefon     TEXT NOT NULL DEFAULT '',
  kontakt_email       TEXT NOT NULL DEFAULT '',
  serie_id            INTEGER,                           -- Serientermine (Teil C)
  an_bm_uebergeben    INTEGER NOT NULL DEFAULT 0 CHECK (an_bm_uebergeben IN (0, 1)),
  freigabe_person_id  INTEGER REFERENCES person(id),
  freigabe_am         TEXT,
  ablehnungsgrund     TEXT NOT NULL DEFAULT '',
  erstellt_am         TEXT NOT NULL DEFAULT (datetime('now')),
  geaendert_am        TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (beginn < ende),
  CHECK (status != 'abgelehnt' OR ablehnungsgrund != '')
);
CREATE INDEX idx_termin_raum_datum ON termin(raum_id, datum);
CREATE INDEX idx_termin_status ON termin(status, datum);
CREATE INDEX idx_termin_bucher ON termin(bucher_id);

-- Belegte Termine dürfen sich im selben Raum nie überschneiden (geplante schon).
CREATE TRIGGER termin_keine_ueberschneidung_insert
BEFORE INSERT ON termin WHEN NEW.status = 'belegt'
BEGIN
  SELECT RAISE(ABORT, 'UEBERSCHNEIDUNG') FROM termin
   WHERE raum_id = NEW.raum_id AND datum = NEW.datum AND status = 'belegt'
     AND beginn < NEW.ende AND NEW.beginn < ende;
END;
CREATE TRIGGER termin_keine_ueberschneidung_update
BEFORE UPDATE OF status, raum_id, datum, beginn, ende ON termin WHEN NEW.status = 'belegt'
BEGIN
  SELECT RAISE(ABORT, 'UEBERSCHNEIDUNG') FROM termin
   WHERE raum_id = NEW.raum_id AND datum = NEW.datum AND status = 'belegt' AND id != NEW.id
     AND beginn < NEW.ende AND NEW.beginn < ende;
END;

-- Gewählte Catering-Anbieter je Termin; die Anfrage-Mail geht nach der Freigabe raus.
CREATE TABLE termin_catering (
  termin_id    INTEGER NOT NULL REFERENCES termin(id),
  kontakt_id   INTEGER NOT NULL REFERENCES kontakt(id),
  gesendet_am  TEXT,
  PRIMARY KEY (termin_id, kontakt_id)
);
