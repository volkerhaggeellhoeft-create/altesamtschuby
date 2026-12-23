-- Raumverwaltung Altes Amt Schuby
-- Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
-- Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
-- Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
-- Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
-- des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
-- Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.

-- Regeln für „Zugang beantragen“, einstellbar im Pflegetool unter „Einstellungen und Texte“.
-- Gelesen und angezeigt werden sie über src/lib/antragsregeln.js.
INSERT INTO einstellung (schluessel, wert, beschreibung) VALUES
  ('antrag_telefon_pflicht',      '1', 'Mindestens eine Telefonnummer (Handy oder Festnetz) ist Pflicht'),
  ('antrag_grund_pflicht',        '1', 'Der Veranstaltungsgrund ist Pflicht'),
  ('antrag_verein_pflicht',       '1', 'Ein Verein ist Pflicht (bei „Nein“ können auch Privatpersonen einen Zugang beantragen)'),
  ('antrag_neuer_verein_erlaubt', '1', 'Vereine, die nicht in der Liste stehen, können einen Zugang beantragen'),
  ('antrag_neuer_verein_nur_bm',  '1', 'Über neue Vereine entscheidet die Bürgermeisterin allein, ohne Bewertung durch den Gebäudemanager'),
  ('antrag_neuer_verein_mail',    '',  'E-Mail-Adresse des Ortskulturrings Schuby für die Information über neue Vereine (leer = keine Mail)');
