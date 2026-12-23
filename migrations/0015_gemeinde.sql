-- Raumverwaltung Altes Amt Schuby
-- Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
-- Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
-- Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
-- Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
-- des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
-- Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.

-- Namen und Bezeichnungen der Gemeinde, einstellbar im Pflegetool (Code: src/lib/gemeinde.js). Startwerte: Schuby.
INSERT INTO einstellung (schluessel, wert, beschreibung) VALUES
  ('gemeinde_app_name', 'Treffpunkt Schuby', 'Name der Anwendung'),
  ('gemeinde_app_kurzname', 'Treffpunkt', 'Kurzname für das Handy'),
  ('gemeinde_name', 'Gemeinde Schuby', 'Name der Gemeinde'),
  ('gemeinde_ort', 'Schuby', 'Ortsname'),
  ('gemeinde_in', 'in Schuby', 'Ort im Satz: „Veranstaltungen …“'),
  ('gemeinde_aus', 'aus Schuby', 'Ort im Satz: „Vereine …“'),
  ('gemeinde_gebaeude', 'Altes Amt', 'Name des Hauptgebäudes ohne Ortsnamen'),
  ('gemeinde_im_gebaeude', 'im Alten Amt', 'Hauptgebäude im Satz: „Was ist los …?“'),
  ('gemeinde_untertitel', 'Bürgerhaus der Gemeinde Schuby', 'Kleine Zeile auf der Startseite'),
  ('gemeinde_amt', 'Bürgermeisterin', 'Amtsbezeichnung'),
  ('gemeinde_amt_artikel', 'die', 'Artikel zur Amtsbezeichnung'),
  ('gemeinde_verband', 'Ortskulturring Schuby', 'Name des Dachverbands'),
  ('gemeinde_verband_artikel', 'der', 'Artikel zum Dachverband');
