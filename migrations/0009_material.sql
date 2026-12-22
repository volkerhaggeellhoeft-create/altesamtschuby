-- Raumverwaltung Altes Amt Schuby
-- Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
-- Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
-- Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
-- Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
-- des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
-- Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.

-- Schritt 3C: Zusatzmaterial (z. B. Beamer, Mikrofonanlage, Geschirr, Stehtische) mit Stückzahl je Gebäude.
-- Freigegebene Termine belegen Material; mehr als vorhanden kann zur selben Zeit nicht vergeben werden.

CREATE TABLE material (
  id            INTEGER PRIMARY KEY,
  gebaeude_id   INTEGER NOT NULL REFERENCES gebaeude(id),
  bezeichnung   TEXT    NOT NULL,
  beschreibung  TEXT    NOT NULL DEFAULT '',
  anzahl        INTEGER NOT NULL DEFAULT 1 CHECK (anzahl >= 1),
  aktiv         INTEGER NOT NULL DEFAULT 1 CHECK (aktiv IN (0, 1)),
  erstellt_am   TEXT    NOT NULL DEFAULT (datetime('now')),
  geaendert_am  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE termin_material (
  termin_id    INTEGER NOT NULL REFERENCES termin(id),
  material_id  INTEGER NOT NULL REFERENCES material(id),
  anzahl       INTEGER NOT NULL CHECK (anzahl >= 1),
  PRIMARY KEY (termin_id, material_id)
);
CREATE INDEX idx_termin_material_material ON termin_material(material_id);

INSERT INTO einstellung (schluessel, wert, beschreibung) VALUES
  ('material_tagesliste', '1', 'Morgens Liste des bereitzustellenden Zusatzmaterials an Gebäudemanager und Bürgermeisterin (1 = ja, 0 = nein)');
