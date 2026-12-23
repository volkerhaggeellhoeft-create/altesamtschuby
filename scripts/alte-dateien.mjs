/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Löscht Dateien früherer Versionen, die das Programm jetzt selbst erzeugt. Läuft vor jedem Veröffentlichen.
// Blieben sie nach dem Einspielen eines Update-Pakets im Ordner public liegen, würden sie die neuen Seiten verdecken.
import { rmSync } from 'node:fs';

for (const datei of ['public/app.webmanifest', 'public/offline.html']) rmSync(new URL(`../${datei}`, import.meta.url), { force: true });
