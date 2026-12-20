-- Raumverwaltung Altes Amt Schuby
-- Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
-- Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
-- Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
-- Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
-- des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
-- Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.

-- Rollen, Rechte und Grundeinstellungen

INSERT INTO rolle (schluessel, bezeichnung, beschreibung) VALUES
  ('administrator',   'Administrator',   'Pflegt Gebäude, Räume, Vereine, Personen, Kontakte und Einstellungen'),
  ('gebaeudemanager', 'Gebäudemanager',  'Gibt Anfragen frei, legt Serientermine an, bewertet Registrierungen vor'),
  ('buergermeister',  'Bürgermeisterin', 'Entscheidet Registrierungen und Kollisionen endgültig, gibt Anfragen frei'),
  ('bucher',          'Bucher',          'Fragt Räume an und verwaltet eigene Termine'),
  ('einsichtnehmer',  'Einsichtnehmer',  'Bürgerin oder Bürger ohne Anmeldung, liest öffentliche Termine');

INSERT INTO recht (schluessel, beschreibung) VALUES
  ('termin.lesen',              'Öffentliche Termine sehen'),
  ('termin.alle_lesen',         'Alle Termine mit Inhalt sehen, auch nicht öffentliche'),
  ('termin.anfragen',           'Räume anfragen und eigene Termine verwalten'),
  ('termin.freigeben',          'Anfragen freigeben oder ablehnen'),
  ('termin.serie',              'Serientermine anlegen'),
  ('termin.verlegen',           'Termine verlegen und Räume sperren'),
  ('kollision.entscheiden',     'Terminkollisionen endgültig entscheiden'),
  ('registrierung.bewerten',    'Registrierungen vorab bewerten'),
  ('registrierung.entscheiden', 'Registrierungen endgültig entscheiden'),
  ('pflege.gebaeude',           'Gebäude pflegen'),
  ('pflege.raeume',             'Räume pflegen'),
  ('pflege.vereine',            'Vereine pflegen'),
  ('pflege.personen',           'Personen und Rollen pflegen'),
  ('pflege.kontakte',           'Kontakte (Catering) pflegen'),
  ('pflege.einstellungen',      'Einstellungen und Texte pflegen'),
  ('protokoll.lesen',           'Änderungsprotokoll lesen');

-- Zuordnung Rolle -> Rechte
INSERT INTO rolle_recht (rolle_id, recht_id)
SELECT r.id, x.id FROM rolle r, recht x WHERE
  (r.schluessel = 'einsichtnehmer'  AND x.schluessel IN ('termin.lesen')) OR
  (r.schluessel = 'bucher'          AND x.schluessel IN ('termin.lesen', 'termin.anfragen')) OR
  (r.schluessel = 'gebaeudemanager' AND x.schluessel IN ('termin.lesen', 'termin.alle_lesen', 'termin.anfragen',
      'termin.freigeben', 'termin.serie', 'termin.verlegen', 'registrierung.bewerten')) OR
  (r.schluessel = 'buergermeister'  AND x.schluessel IN ('termin.lesen', 'termin.alle_lesen', 'termin.anfragen',
      'termin.freigeben', 'termin.serie', 'termin.verlegen', 'kollision.entscheiden',
      'registrierung.bewerten', 'registrierung.entscheiden')) OR
  (r.schluessel = 'administrator'   AND x.schluessel IN ('termin.lesen', 'termin.alle_lesen',
      'pflege.gebaeude', 'pflege.raeume', 'pflege.vereine', 'pflege.personen', 'pflege.kontakte',
      'pflege.einstellungen', 'protokoll.lesen'));

INSERT INTO einstellung (schluessel, wert, beschreibung) VALUES
  ('sitzung_stunden',          '8',   'So lange bleibt man angemeldet (Stunden)'),
  ('fehlversuche_max',         '5',   'Fehlversuche bis zur Sperre'),
  ('sperre_minuten',           '15',  'Dauer der Sperre nach zu vielen Fehlversuchen (Minuten)'),
  ('link_erstes_passwort_std', '48',  'Gültigkeit des Links für das erste Passwort (Stunden)'),
  ('link_zuruecksetzen_std',   '1',   'Gültigkeit des Links zum Zurücksetzen (Stunden)'),
  ('erinnerung_offen_tage',    '2',   'Erinnerung an offene Anfragen nach (Tagen)'),
  ('nutzungsregeln',           'Hier stehen die Nutzungsregeln für die Räume im Alten Amt. Der Text wird im Pflegetool gepflegt.',
                               'Nutzungsregeln, die Bucher bei der Registrierung bestätigen'),
  ('rauminformationen',        'Hier stehen allgemeine Informationen für Bucher (z. B. Schlüssel, Kosten, Kaution).',
                               'Informationen, die Bucher bei der Registrierung zur Kenntnis nehmen'),
  ('impressum_anbieter',       'Gemeinde Schuby, vertreten durch die Bürgermeisterin, Hauptstraße 41, 24887 Silberstedt, Tel. 04626 96-0, Fax 04626 96-96',
                               'Anbieterangabe für Impressum und Datenschutz');

INSERT INTO gebaeude (bezeichnung, ort) VALUES ('Altes Amt Schuby', 'Schuby');
