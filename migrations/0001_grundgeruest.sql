-- Raumverwaltung Altes Amt Schuby
-- Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
-- Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
-- Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
-- Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
-- des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
-- Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.

-- Raumverwaltung Altes Amt Schuby – Grundgerüst (Schritt 2)
-- Stammdaten, Personen, Rollen und Rechte, Anmeldung, Protokoll.
-- Termine, Registrierungen und Newsletter folgen in eigenen Migrationen.


CREATE TABLE gebaeude (
  id            INTEGER PRIMARY KEY,
  bezeichnung   TEXT    NOT NULL UNIQUE,
  strasse       TEXT    NOT NULL DEFAULT '',
  plz           TEXT    NOT NULL DEFAULT '',
  ort           TEXT    NOT NULL DEFAULT '',
  beschreibung  TEXT    NOT NULL DEFAULT '',
  aktiv         INTEGER NOT NULL DEFAULT 1 CHECK (aktiv IN (0, 1)),
  erstellt_am   TEXT    NOT NULL DEFAULT (datetime('now')),
  geaendert_am  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE raum (
  id                        INTEGER PRIMARY KEY,
  gebaeude_id               INTEGER NOT NULL REFERENCES gebaeude(id),
  bezeichnung               TEXT    NOT NULL,
  plaetze                   INTEGER CHECK (plaetze IS NULL OR plaetze >= 0),
  groesse_qm                REAL    CHECK (groesse_qm IS NULL OR groesse_qm >= 0),
  ausstattung               TEXT    NOT NULL DEFAULT '',
  barrierefrei              INTEGER NOT NULL DEFAULT 0 CHECK (barrierefrei IN (0, 1)),
  barrierefreiheit_details  TEXT    NOT NULL DEFAULT '',
  besonderheiten            TEXT    NOT NULL DEFAULT '',
  nutzung_von               TEXT    NOT NULL DEFAULT '08:00' CHECK (nutzung_von GLOB '[0-2][0-9]:[0-5][0-9]'),
  nutzung_bis               TEXT    NOT NULL DEFAULT '22:00' CHECK (nutzung_bis GLOB '[0-2][0-9]:[0-5][0-9]'),
  aktiv                     INTEGER NOT NULL DEFAULT 1 CHECK (aktiv IN (0, 1)),
  erstellt_am               TEXT    NOT NULL DEFAULT (datetime('now')),
  geaendert_am              TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (gebaeude_id, bezeichnung),
  CHECK (nutzung_von < nutzung_bis)
);

CREATE TABLE verein (
  id            INTEGER PRIMARY KEY,
  name          TEXT    NOT NULL UNIQUE,
  strasse       TEXT    NOT NULL DEFAULT '',
  plz           TEXT    NOT NULL DEFAULT '',
  ort           TEXT    NOT NULL DEFAULT '',
  telefon       TEXT    NOT NULL DEFAULT '',
  email         TEXT    NOT NULL DEFAULT '',
  website       TEXT    NOT NULL DEFAULT '',
  aktiv         INTEGER NOT NULL DEFAULT 1 CHECK (aktiv IN (0, 1)),
  erstellt_am   TEXT    NOT NULL DEFAULT (datetime('now')),
  geaendert_am  TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Ansprechpersonen eines Vereins (aus der OKR-Liste), ohne eigenen Zugang
CREATE TABLE verein_ansprechpartner (
  id            INTEGER PRIMARY KEY,
  verein_id     INTEGER NOT NULL REFERENCES verein(id),
  name          TEXT    NOT NULL,
  funktion      TEXT    NOT NULL DEFAULT '',
  telefon       TEXT    NOT NULL DEFAULT '',
  email         TEXT    NOT NULL DEFAULT '',
  aktiv         INTEGER NOT NULL DEFAULT 1 CHECK (aktiv IN (0, 1))
);

-- Personen mit Zugang: Administrator, Gebäudemanager, Bürgermeisterin, Bucher
CREATE TABLE person (
  id                INTEGER PRIMARY KEY,
  vorname           TEXT    NOT NULL,
  nachname          TEXT    NOT NULL,
  strasse           TEXT    NOT NULL DEFAULT '',
  plz               TEXT    NOT NULL DEFAULT '',
  ort               TEXT    NOT NULL DEFAULT '',
  telefon_festnetz  TEXT    NOT NULL DEFAULT '',
  telefon_handy     TEXT    NOT NULL DEFAULT '',
  email             TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  verein_id         INTEGER REFERENCES verein(id),
  kennung           TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  passwort_hash     TEXT,                       -- NULL, bis die Person ihr Passwort festlegt
  status            TEXT    NOT NULL DEFAULT 'eingeladen'
                    CHECK (status IN ('eingeladen', 'aktiv', 'deaktiviert')),
  fehlversuche      INTEGER NOT NULL DEFAULT 0,
  gesperrt_bis      TEXT,
  letzte_anmeldung  TEXT,
  erstellt_am       TEXT    NOT NULL DEFAULT (datetime('now')),
  geaendert_am      TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE rolle (
  id            INTEGER PRIMARY KEY,
  schluessel    TEXT NOT NULL UNIQUE,
  bezeichnung   TEXT NOT NULL,
  beschreibung  TEXT NOT NULL DEFAULT ''
);

CREATE TABLE recht (
  id            INTEGER PRIMARY KEY,
  schluessel    TEXT NOT NULL UNIQUE,
  beschreibung  TEXT NOT NULL
);

CREATE TABLE rolle_recht (
  rolle_id  INTEGER NOT NULL REFERENCES rolle(id),
  recht_id  INTEGER NOT NULL REFERENCES recht(id),
  PRIMARY KEY (rolle_id, recht_id)
);

CREATE TABLE person_rolle (
  person_id  INTEGER NOT NULL REFERENCES person(id),
  rolle_id   INTEGER NOT NULL REFERENCES rolle(id),
  PRIMARY KEY (person_id, rolle_id)
);

-- Hinterlegte Kontakte ohne Zugang, z. B. Catering (beliebig viele)
CREATE TABLE kontakt (
  id            INTEGER PRIMARY KEY,
  art           TEXT    NOT NULL DEFAULT 'catering' CHECK (art IN ('catering', 'sonstiges')),
  name          TEXT    NOT NULL,
  firma         TEXT    NOT NULL DEFAULT '',
  strasse       TEXT    NOT NULL DEFAULT '',
  plz           TEXT    NOT NULL DEFAULT '',
  ort           TEXT    NOT NULL DEFAULT '',
  telefon       TEXT    NOT NULL DEFAULT '',
  email         TEXT    NOT NULL DEFAULT '',
  gebaeude_id   INTEGER REFERENCES gebaeude(id),   -- NULL = für alle Gebäude
  aktiv         INTEGER NOT NULL DEFAULT 1 CHECK (aktiv IN (0, 1)),
  erstellt_am   TEXT    NOT NULL DEFAULT (datetime('now')),
  geaendert_am  TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Anmeldesitzungen; gespeichert wird nur der Hash des Cookie-Werts
CREATE TABLE sitzung (
  token_hash   TEXT PRIMARY KEY,
  person_id    INTEGER NOT NULL REFERENCES person(id),
  csrf         TEXT NOT NULL,
  laeuft_ab    TEXT NOT NULL,
  erstellt_am  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Einmal-Links: erstes Passwort, Passwort zurücksetzen (später: Newsletter)
CREATE TABLE token (
  token_hash   TEXT PRIMARY KEY,
  art          TEXT NOT NULL CHECK (art IN ('erstes_passwort', 'passwort_zuruecksetzen', 'newsletter')),
  person_id    INTEGER REFERENCES person(id),
  laeuft_ab    TEXT NOT NULL,
  benutzt_am   TEXT,
  erstellt_am  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE protokoll (
  id            INTEGER PRIMARY KEY,
  wann          TEXT    NOT NULL DEFAULT (datetime('now')),
  person_id     INTEGER REFERENCES person(id),
  tabelle       TEXT    NOT NULL,
  datensatz_id  INTEGER,
  aktion        TEXT    NOT NULL,
  alt           TEXT,
  neu           TEXT
);

CREATE TABLE einstellung (
  schluessel    TEXT PRIMARY KEY,
  wert          TEXT NOT NULL,
  beschreibung  TEXT NOT NULL DEFAULT ''
);

CREATE INDEX idx_raum_gebaeude ON raum(gebaeude_id);
CREATE INDEX idx_person_verein ON person(verein_id);
CREATE INDEX idx_sitzung_person ON sitzung(person_id);
CREATE INDEX idx_protokoll_tabelle ON protokoll(tabelle, datensatz_id);
