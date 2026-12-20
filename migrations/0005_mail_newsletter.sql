-- Raumverwaltung Altes Amt Schuby
-- Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
-- Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
-- Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
-- Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
-- des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
-- Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.

-- Schritt 3B: Mailausgang, Newsletter, Erinnerungen

-- Warteschlange für Mails, die nicht sofort verschickt werden (Newsletter, Wiederholung nach Fehler).
-- Verschickte Mails werden nach 30 Tagen gelöscht.
CREATE TABLE mail_ausgang (
  id            INTEGER PRIMARY KEY,
  an            TEXT NOT NULL,
  roh           TEXT NOT NULL,                 -- fertige Mail im MIME-Format
  art           TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'offen' CHECK (status IN ('offen', 'gesendet', 'fehler')),
  versuche      INTEGER NOT NULL DEFAULT 0,
  fehler        TEXT NOT NULL DEFAULT '',
  erstellt_am   TEXT NOT NULL DEFAULT (datetime('now')),
  gesendet_am   TEXT
);
CREATE INDEX idx_mail_ausgang_status ON mail_ausgang(status, id);

-- Newsletter: Anmeldung mit Bestätigung (Double-Opt-in), Abmeldung über Link in jeder Mail
CREATE TABLE newsletter (
  id                  INTEGER PRIMARY KEY,
  email               TEXT NOT NULL UNIQUE COLLATE NOCASE,
  status              TEXT NOT NULL DEFAULT 'offen' CHECK (status IN ('offen', 'aktiv')),
  bestaetigung_hash   TEXT,
  abmelde_schluessel  TEXT NOT NULL,           -- erlaubt nur das Abmelden
  datenschutz_am      TEXT NOT NULL,
  erstellt_am         TEXT NOT NULL DEFAULT (datetime('now')),
  bestaetigt_am       TEXT
);

ALTER TABLE termin ADD COLUMN erinnert_am TEXT;      -- Erinnerung an die buchende Person verschickt
ALTER TABLE termin ADD COLUMN newsletter_am TEXT;    -- im Newsletter angekündigt

INSERT INTO einstellung (schluessel, wert, beschreibung) VALUES
  ('mail_absender_name',      'Altes Amt Schuby', 'Absendername der Mails'),
  ('erinnerung_termin_tage',  '1',  'Erinnerung an die buchende Person so viele Tage vor dem Termin (0 = aus)'),
  ('newsletter_aktiv',        '1',  'Newsletter mit neuen öffentlichen Veranstaltungen verschicken (1 = ja, 0 = nein)');
