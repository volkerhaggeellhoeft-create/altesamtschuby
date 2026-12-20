/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Termine lesen und für die jeweilige Person sichtbar aufbereiten.
import { minuten } from './zeit.js';

// Sichtbarkeit nach Lastenheft:
// - Bürgerinnen und Bürger sehen belegte Termine; nicht öffentliche nur als "Gebucht".
// - Geplante (noch nicht freigegebene) Termine erscheinen blass und nur, wenn sie öffentlich sind.
// - Gebäudemanager, Bürgermeisterin und Administrator sehen alles mit Inhalt.
// - Bucher sehen ihre eigenen Termine immer mit Inhalt.
export function sichtbar(t, person) {
  if (t.status !== 'geplant' && t.status !== 'belegt') return null;
  const alle = person?.darf('termin.alle_lesen');
  const eigen = person && t.bucher_id === person.id;
  if (alle || eigen) return { ...t, anzeige: t.titel, verein_anzeige: t.verein_name || '', blass: t.status === 'geplant', verdeckt: false };
  if (t.status === 'geplant' && !t.oeffentlich) return null;
  if (!t.oeffentlich) return { ...t, anzeige: 'Gebucht', verein_anzeige: '', beschreibung: '', blass: false, verdeckt: true };
  return { ...t, anzeige: t.titel, verein_anzeige: t.verein_name || '', blass: t.status === 'geplant', verdeckt: false };
}

const AUSWAHL = `SELECT t.*, r.bezeichnung AS raum_name, r.gebaeude_id, g.bezeichnung AS gebaeude_name, v.name AS verein_name
  FROM termin t JOIN raum r ON r.id = t.raum_id JOIN gebaeude g ON g.id = r.gebaeude_id LEFT JOIN verein v ON v.id = t.verein_id`;

export async function termineZeitraum(env, person, { von, bis, gebaeudeId = null }) {
  const sql = `${AUSWAHL} WHERE t.datum BETWEEN ? AND ? AND t.status IN ('geplant', 'belegt')
    ${gebaeudeId ? 'AND r.gebaeude_id = ?' : ''} ORDER BY t.datum, t.beginn, r.bezeichnung`;
  const st = env.DB.prepare(sql);
  const rows = (await (gebaeudeId ? st.bind(von, bis, gebaeudeId) : st.bind(von, bis)).all()).results;
  return rows.map((t) => sichtbar(t, person)).filter(Boolean);
}

export async function terminLaden(env, id) {
  return env.DB.prepare(`${AUSWAHL} WHERE t.id = ?`).bind(id).first();
}

export const ueberschneiden = (a, b) => a.raum_id === b.raum_id && a.datum === b.datum
  && minuten(a.beginn) < minuten(b.ende) && minuten(b.beginn) < minuten(a.ende);

// Andere Termine im selben Raum, die sich zeitlich überschneiden
export async function konflikte(env, { raum_id, datum, beginn, ende, id = 0 }) {
  return (await env.DB.prepare(
    `${AUSWAHL} WHERE t.raum_id = ? AND t.datum = ? AND t.status IN ('geplant', 'belegt') AND t.id != ?
       AND t.beginn < ? AND ? < t.ende ORDER BY t.beginn`
  ).bind(raum_id, datum, id, ende, beginn).all()).results;
}

export const STATUS_TEXT = { geplant: 'Geplant (wartet auf Freigabe)', belegt: 'Freigegeben', abgelehnt: 'Abgelehnt', abgesagt: 'Abgesagt' };
