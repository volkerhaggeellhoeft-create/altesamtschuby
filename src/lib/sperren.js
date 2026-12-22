/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Raumsperren: Abfragen für Buchen, Serien, Übersicht und das Anlegen einer Sperre.
import { plusTage } from './zeit.js';

// Aktive Sperren eines Raums, die einen Zeitraum an einem Tag berühren
export async function sperrenFuer(env, { raum_id, datum, beginn, ende }) {
  return (await env.DB.prepare(
    `SELECT s.* FROM sperre s JOIN sperre_raum sr ON sr.sperre_id = s.id
      WHERE sr.raum_id = ? AND s.status = 'aktiv' AND ? > s.von_datum || ' ' || s.von_zeit AND ? < s.bis_datum || ' ' || s.bis_zeit`
  ).bind(raum_id, `${datum} ${ende}`, `${datum} ${beginn}`).all()).results;
}

// Text für Hinweise: "gesperrt (Renovierung)" bzw. nur "gesperrt", wenn kein öffentlicher Grund
export const sperrText = (s, mitGrund = true) => (mitGrund && s.grund ? `gesperrt (${s.grund})` : 'gesperrt');

export const zeitraumText = (s, datumKurz) => {
  const bis = s.bis_zeit === '24:00' ? '' : ` ${s.bis_zeit} Uhr`;
  const von = s.von_zeit === '00:00' ? '' : ` ${s.von_zeit} Uhr`;
  if (s.von_datum === s.bis_datum) {
    return s.von_zeit === '00:00' && s.bis_zeit === '24:00' ? `${datumKurz(s.von_datum)}, ganztägig` : `${datumKurz(s.von_datum)}, ${s.von_zeit} bis ${s.bis_zeit} Uhr`;
  }
  return `${datumKurz(s.von_datum)}${von} bis ${datumKurz(s.bis_datum)}${bis}`;
};

// Sperren als Tageseinträge für die Übersicht (ein Eintrag je Raum und Tag)
export async function sperrEintraege(env, person, { von, bis, gebaeudeId }) {
  const rows = (await env.DB.prepare(
    `SELECT s.*, sr.raum_id, r.bezeichnung AS raum_name FROM sperre s JOIN sperre_raum sr ON sr.sperre_id = s.id JOIN raum r ON r.id = sr.raum_id
      WHERE s.status = 'aktiv' AND s.von_datum <= ? AND s.bis_datum >= ? AND r.gebaeude_id = ?`
  ).bind(bis, von, gebaeudeId).all()).results;
  const intern = person?.darf('termin.alle_lesen');
  const liste = [];
  for (const s of rows) {
    for (let d = s.von_datum < von ? von : s.von_datum; d <= s.bis_datum && d <= bis; d = plusTage(d, 1)) {
      const beginn = d === s.von_datum ? s.von_zeit : '00:00';
      const ende = d === s.bis_datum ? s.bis_zeit : '24:00';
      if (beginn >= ende) continue;
      liste.push({ gesperrt: true, sperre_id: s.id, raum_id: s.raum_id, raum_name: s.raum_name, datum: d, beginn, ende,
        ganztags: beginn === '00:00' && ende === '24:00',
        anzeige: (intern || s.oeffentlich) && s.grund ? `Gesperrt: ${s.grund}` : 'Gesperrt', verein_anzeige: '', link: intern ? `/sperren/${s.id}` : '' });
    }
  }
  return liste;
}

// Termine (angefragt oder freigegeben), die in eine geplante Sperre fallen
export async function betroffeneTermine(env, { raumIds, vonDatum, vonZeit, bisDatum, bisZeit }) {
  if (!raumIds.length) return [];
  return (await env.DB.prepare(
    `SELECT t.*, r.bezeichnung AS raum_name, v.name AS verein_name FROM termin t JOIN raum r ON r.id = t.raum_id LEFT JOIN verein v ON v.id = t.verein_id
      WHERE t.status IN ('geplant', 'belegt') AND t.raum_id IN (${raumIds.map(() => '?').join(',')})
        AND t.datum || ' ' || t.ende > ? AND t.datum || ' ' || t.beginn < ?
      ORDER BY t.datum, t.beginn`
  ).bind(...raumIds, `${vonDatum} ${vonZeit}`, `${bisDatum} ${bisZeit}`).all()).results;
}
