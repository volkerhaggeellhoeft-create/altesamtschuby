-- Raumverwaltung Altes Amt Schuby
-- Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
-- Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
-- Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
-- Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
-- des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
-- Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.

-- Vereine aus der Liste des OKR Schuby (erzeugt von scripts/vereine-import.mjs)

INSERT INTO verein (name, website) VALUES ('Gemeinde Schuby', 'https://www.schuby.de');
INSERT INTO verein_ansprechpartner (verein_id, name, funktion, telefon, email) SELECT id, 'Petra Schulze', 'Bürgermeisterin', '304918', '' FROM verein WHERE name = 'Gemeinde Schuby';
INSERT INTO verein (name, website) VALUES ('Ev. Kirchengemeinde St. Michaelis Schuby', '');
INSERT INTO verein_ansprechpartner (verein_id, name, funktion, telefon, email) SELECT id, 'Michael Herold', 'Vorsitzender des Vereins', '4417', '' FROM verein WHERE name = 'Ev. Kirchengemeinde St. Michaelis Schuby';
INSERT INTO verein (name, website) VALUES ('Freiwillige Feuerwehr Schuby', '');
INSERT INTO verein_ansprechpartner (verein_id, name, funktion, telefon, email) SELECT id, 'Marco Kroymann-Meyer', 'Wehrführer', '0179 3435666', '' FROM verein WHERE name = 'Freiwillige Feuerwehr Schuby';
INSERT INTO verein (name, website) VALUES ('DRK Ortsverein Schuby', '');
INSERT INTO verein_ansprechpartner (verein_id, name, funktion, telefon, email) SELECT id, 'Janina Detlefsen', 'Ansprechpartnerin', '990088', '' FROM verein WHERE name = 'DRK Ortsverein Schuby';
INSERT INTO verein_ansprechpartner (verein_id, name, funktion, telefon, email) SELECT id, 'Catrin Haß', 'Ansprechpartnerin', '948088', '' FROM verein WHERE name = 'DRK Ortsverein Schuby';
INSERT INTO verein (name, website) VALUES ('Schleswiger Husaren', '');
INSERT INTO verein_ansprechpartner (verein_id, name, funktion, telefon, email) SELECT id, 'Sönke Matz', 'Vorsitzender des Vereins', '4070', '' FROM verein WHERE name = 'Schleswiger Husaren';
INSERT INTO verein (name, website) VALUES ('Männergesangverein Schuby', '');
INSERT INTO verein_ansprechpartner (verein_id, name, funktion, telefon, email) SELECT id, 'Hans-Werner Moritz', 'Vorsitzender des Vereins', '41462', '' FROM verein WHERE name = 'Männergesangverein Schuby';
INSERT INTO verein (name, website) VALUES ('Schubyer Reiterverein', '');
INSERT INTO verein_ansprechpartner (verein_id, name, funktion, telefon, email) SELECT id, 'Tina Möller', 'Vorsitzende des Vereins', '41222', '' FROM verein WHERE name = 'Schubyer Reiterverein';
INSERT INTO verein (name, website) VALUES ('Schleiblasorchester Schleswig e.V.', '');
INSERT INTO verein_ansprechpartner (verein_id, name, funktion, telefon, email) SELECT id, 'Sönke Rades', 'Vorsitzender des Vereins', '0171 2174401', '' FROM verein WHERE name = 'Schleiblasorchester Schleswig e.V.';
INSERT INTO verein (name, website) VALUES ('SSF Südschleswiger Verein, Bezirk Schuby', '');
INSERT INTO verein_ansprechpartner (verein_id, name, funktion, telefon, email) SELECT id, 'Manuel Barz', 'Vorsitzender des Vereins', '', '' FROM verein WHERE name = 'SSF Südschleswiger Verein, Bezirk Schuby';
INSERT INTO verein (name, website) VALUES ('Siedlergemeinschaft Schuby 1991', '');
INSERT INTO verein_ansprechpartner (verein_id, name, funktion, telefon, email) SELECT id, 'Dietmar Dollase', 'Vorsitzender des Vereins', '41057', '' FROM verein WHERE name = 'Siedlergemeinschaft Schuby 1991';
INSERT INTO verein (name, website) VALUES ('Förderverein Grundschule Schuby', '');
INSERT INTO verein_ansprechpartner (verein_id, name, funktion, telefon, email) SELECT id, 'Nicole Portius', 'Vorsitzende des Vereins', '', '' FROM verein WHERE name = 'Förderverein Grundschule Schuby';
INSERT INTO verein (name, website) VALUES ('Sozialverband Deutschland, Ortsverband Schuby', '');
INSERT INTO verein_ansprechpartner (verein_id, name, funktion, telefon, email) SELECT id, 'Harald Müller', 'Vorsitzender des Vereins', '9787742', '' FROM verein WHERE name = 'Sozialverband Deutschland, Ortsverband Schuby';
INSERT INTO verein (name, website) VALUES ('Wildtierrettung Schuby e.V.', '');
INSERT INTO verein_ansprechpartner (verein_id, name, funktion, telefon, email) SELECT id, 'Arne Hinrichsen', 'Vorsitzender des Vereins', '0176 55922002', '' FROM verein WHERE name = 'Wildtierrettung Schuby e.V.';
INSERT INTO verein (name, website) VALUES ('Sportverein VfB Schuby', 'www-vfb-schuby.de');
INSERT INTO verein_ansprechpartner (verein_id, name, funktion, telefon, email) SELECT id, 'Steffen Bartsch', 'Vorsitzender des Vereins', '17681134192', '' FROM verein WHERE name = 'Sportverein VfB Schuby';
