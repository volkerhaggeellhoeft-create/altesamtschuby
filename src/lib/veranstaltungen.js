/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Veranstaltungen der Vereine an beliebigen Orten (ohne Raum) und die gemeinsame Liste mit den Raumterminen.
import { jetzt, plusTage } from './zeit.js';

export const VORLAUF_TAGE = 548; // höchstens etwa 18 Monate im Voraus, wie bei den Räumen

const AUSWAHL = `SELECT x.*, v.name AS verein_name FROM veranstaltung x JOIN verein v ON v.id = x.verein_id`;

export async function veranstaltungLaden(env, id) {
  return env.DB.prepare(`${AUSWAHL} WHERE x.id = ?`).bind(id).first();
}

// Eigene Veranstaltungen: alles vom eigenen Verein und alles selbst Eingetragene
export async function eigeneVeranstaltungen(env, person) {
  return (await env.DB.prepare(`${AUSWAHL} WHERE x.status = 'aktiv' AND x.datum >= ? AND (x.person_id = ? OR x.verein_id = ?) ORDER BY x.datum, x.beginn`)
    .bind(jetzt().datum, person.id, person.verein_id ?? 0).all()).results;
}

// Bearbeiten darf, wer für denselben Verein eintragen darf, dazu Gebäudemanager und Bürgermeisterin
export const darfBearbeiten = (x, person) => !!person && (person.darf('veranstaltung.verwalten')
  || (person.darf('veranstaltung.eintragen') && !!person.verein_id && person.verein_id === x.verein_id));

// Alle kommenden Veranstaltungen für die Öffentlichkeit: freigegebene öffentliche Raumtermine und Veranstaltungen an anderen Orten.
// Von einer Serie steht nur der nächste Termin in der Liste, die weiteren Tage in „weitere“.
export async function kommendeVeranstaltungen(env) {
  const { datum: heute, uhrzeit } = jetzt();
  const bis = plusTage(heute, VORLAUF_TAGE);
  const [raumtermine, andere] = await env.DB.batch([
    env.DB.prepare(`SELECT t.id, t.titel, t.datum, t.beginn, t.ende, t.serie_id, t.verein_id, v.name AS verein_name,
        g.id AS gebaeude_id, g.bezeichnung AS ort, r.bezeichnung AS ort_zusatz
      FROM termin t JOIN raum r ON r.id = t.raum_id JOIN gebaeude g ON g.id = r.gebaeude_id LEFT JOIN verein v ON v.id = t.verein_id
      WHERE t.status = 'belegt' AND t.oeffentlich = 1 AND t.datum BETWEEN ? AND ? ORDER BY t.datum, t.beginn`).bind(heute, bis),
    env.DB.prepare(`SELECT x.id, x.titel, x.datum, x.beginn, x.ende, x.verein_id, v.name AS verein_name, x.ort, x.ort_zusatz
      FROM veranstaltung x JOIN verein v ON v.id = x.verein_id
      WHERE x.status = 'aktiv' AND x.datum BETWEEN ? AND ?`).bind(heute, bis),
  ]);
  const liste = [
    ...raumtermine.results.map((t) => ({ ...t, link: `/termin/${t.id}` })),
    ...andere.results.map((x) => ({ ...x, link: `/veranstaltung/${x.id}` })),
  ].filter((x) => x.datum > heute || !x.ende || x.ende > uhrzeit)
    .sort((a, b) => (a.datum + a.beginn).localeCompare(b.datum + b.beginn) || a.titel.localeCompare(b.titel, 'de'));
  const serien = new Map();
  return liste.filter((x) => {
    if (!x.serie_id) return true;
    const erster = serien.get(x.serie_id);
    if (erster) { erster.weitere.push(x.datum); return false; }
    x.weitere = [];
    serien.set(x.serie_id, x);
    return true;
  });
}
