/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Kalenderdateien (.ics, RFC 5545) für Termine – für den Download und als Mailanhang.
import { G } from './gemeinde.js';
import { alsUtcIcs } from './zeit.js';

const icsText = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const enc = new TextEncoder();

// Zeilen über 75 Byte umbrechen
function falten(zeile) {
  if (enc.encode(zeile).length <= 75) return zeile;
  const teile = [];
  let rest = zeile, max = 75;
  while (enc.encode(rest).length > max) {
    let n = Math.min(rest.length, max);
    while (enc.encode(rest.slice(0, n)).length > max) n--;
    teile.push(rest.slice(0, n));
    rest = rest.slice(n);
    max = 74;
  }
  teile.push(rest);
  return teile.join('\r\n ');
}

// t: Termin mit raum_name; g: Gebäude; titel/beschreibung: was angezeigt werden darf
export function icsFuerTermin({ t, g, titel, beschreibung = '', url = '', host = 'raumverwaltung', abgesagt = false, art = 'termin' }) {
  const stempel = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const ort = [t.raum_name, g?.bezeichnung, g?.strasse, `${g?.plz || ''} ${g?.ort || ''}`.trim()].filter(Boolean).join(', ');
  const zeilen = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//${icsText(G.gemeinde)}//Raumverwaltung ${icsText(G.gebaeude)}//DE`, 'CALSCALE:GREGORIAN',
    `METHOD:${abgesagt ? 'CANCEL' : 'PUBLISH'}`,
    'BEGIN:VEVENT', `UID:${art}-${t.id}@${host}`, `DTSTAMP:${stempel}`, `SEQUENCE:${(Number(t.ics_sequenz) || 0) + (abgesagt ? 1 : 0)}`,
    `DTSTART:${alsUtcIcs(t.datum, t.beginn)}`, ...(t.ende ? [`DTEND:${alsUtcIcs(t.datum, t.ende)}`] : []),
    `SUMMARY:${icsText(titel)}`, `LOCATION:${icsText(ort)}`,
    ...(beschreibung ? [`DESCRIPTION:${icsText(beschreibung)}`] : []),
    ...(url ? [`URL:${url}`] : []),
    `STATUS:${abgesagt ? 'CANCELLED' : 'CONFIRMED'}`,
    'END:VEVENT', 'END:VCALENDAR',
  ];
  return zeilen.map(falten).join('\r\n') + '\r\n';
}

// Mehrere Termine in einer Kalenderdatei (z. B. alle Termine einer Serie)
export function icsMehrere(liste) {
  const ereignisse = liste.map((a) => {
    const einzeln = icsFuerTermin(a);
    return einzeln.slice(einzeln.indexOf('BEGIN:VEVENT'), einzeln.indexOf('END:VEVENT') + 'END:VEVENT'.length);
  });
  const erster = icsFuerTermin(liste[0]);
  const kopf = erster.slice(0, erster.indexOf('BEGIN:VEVENT'));
  return `${kopf}${ereignisse.join('\r\n')}\r\nEND:VCALENDAR\r\n`;
}
