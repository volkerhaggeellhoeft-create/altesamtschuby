-- Raumverwaltung Altes Amt Schuby
-- Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
-- Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
-- Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
-- Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
-- des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
-- Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.

-- Veranstaltungsübersicht: Termine der Vereine an beliebigen Orten, unabhängig von Gebäuden und Räumen

CREATE TABLE veranstaltung (
  id              INTEGER PRIMARY KEY,
  titel           TEXT NOT NULL CHECK (titel != ''),
  beschreibung    TEXT NOT NULL DEFAULT '',
  datum           TEXT NOT NULL CHECK (datum GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  beginn          TEXT NOT NULL CHECK (beginn GLOB '[0-2][0-9]:[0-5][0-9]'),
  ende            TEXT NOT NULL DEFAULT '' CHECK (ende = '' OR (ende GLOB '[0-2][0-9]:[0-5][0-9]' AND beginn < ende)),
  ort             TEXT NOT NULL CHECK (ort != ''),
  ort_zusatz      TEXT NOT NULL DEFAULT '',            -- Straße oder Treffpunkt
  verein_id       INTEGER NOT NULL REFERENCES verein(id),
  person_id       INTEGER NOT NULL REFERENCES person(id), -- hat eingetragen
  status          TEXT NOT NULL DEFAULT 'aktiv' CHECK (status IN ('aktiv', 'entfernt')),
  entfernt_grund  TEXT NOT NULL DEFAULT '',
  ics_sequenz     INTEGER NOT NULL DEFAULT 0,
  newsletter_am   TEXT,                                -- im Newsletter angekündigt
  erstellt_am     TEXT NOT NULL DEFAULT (datetime('now')),
  geaendert_am    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_veranstaltung_datum ON veranstaltung(status, datum);
CREATE INDEX idx_veranstaltung_verein ON veranstaltung(verein_id, datum);

INSERT INTO recht (schluessel, beschreibung) VALUES
  ('veranstaltung.eintragen', 'Veranstaltungen des eigenen Vereins an anderen Orten eintragen'),
  ('veranstaltung.verwalten', 'Veranstaltungen aller Vereine eintragen, ändern und entfernen');

INSERT INTO rolle_recht (rolle_id, recht_id)
SELECT r.id, x.id FROM rolle r, recht x WHERE
  (r.schluessel = 'bucher' AND x.schluessel = 'veranstaltung.eintragen') OR
  (r.schluessel IN ('gebaeudemanager', 'buergermeister') AND x.schluessel IN ('veranstaltung.eintragen', 'veranstaltung.verwalten'));
