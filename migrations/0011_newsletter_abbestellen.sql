-- Raumverwaltung Altes Amt Schuby
-- Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
-- Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
-- Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
-- Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
-- des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
-- Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.

-- Newsletter: Zeitpunkt der letzten Hinweis- und Abbestell-Mail, damit niemand ein Postfach mit
-- wiederholten Eingaben überfluten kann.
ALTER TABLE newsletter ADD COLUMN hinweis_am TEXT;      -- „Sie sind bereits angemeldet“ verschickt
ALTER TABLE newsletter ADD COLUMN abmeldelink_am TEXT;  -- Link zum Abbestellen auf Wunsch verschickt
