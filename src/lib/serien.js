/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Gesetzliche Feiertage in Schleswig-Holstein und Berechnung der Einzeltermine einer Serie.
import { plusTage } from './zeit.js';

// Ostersonntag nach der Gaußschen Osterformel (gregorianischer Kalender)
function ostersonntag(jahr) {
  const a = jahr % 19, b = Math.floor(jahr / 100), c = jahr % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monat = Math.floor((h + l - 7 * m + 114) / 31), tag = ((h + l - 7 * m + 114) % 31) + 1;
  return `${jahr}-${String(monat).padStart(2, '0')}-${String(tag).padStart(2, '0')}`;
}

// Liefert { 'JJJJ-MM-TT': 'Name' } für ein Jahr
export function feiertageSH(jahr) {
  const ostern = ostersonntag(jahr);
  return {
    [`${jahr}-01-01`]: 'Neujahr',
    [plusTage(ostern, -2)]: 'Karfreitag',
    [plusTage(ostern, 1)]: 'Ostermontag',
    [`${jahr}-05-01`]: 'Tag der Arbeit',
    [plusTage(ostern, 39)]: 'Christi Himmelfahrt',
    [plusTage(ostern, 50)]: 'Pfingstmontag',
    [`${jahr}-10-03`]: 'Tag der Deutschen Einheit',
    [`${jahr}-10-31`]: 'Reformationstag',
    [`${jahr}-12-25`]: '1. Weihnachtstag',
    [`${jahr}-12-26`]: '2. Weihnachtstag',
  };
}

export function feiertag(datum) {
  return feiertageSH(Number(datum.slice(0, 4)))[datum] || '';
}

const wochentagVon = (datum) => new Date(`${datum}T12:00:00Z`).getUTCDay();

// Alle Termine einer Serie zwischen start und ende (jeweils einschließlich)
// rhythmus: woechentlich | vierzehntaegig | monatlich; monatswoche 1–4 oder 5 = letzter im Monat
export function seriendaten({ rhythmus, wochentag, monatswoche, start, ende }) {
  const daten = [];
  if (rhythmus === 'monatlich') {
    let jahr = Number(start.slice(0, 4)), monat = Number(start.slice(5, 7));
    while (daten.length < 60) {
      const erster = `${jahr}-${String(monat).padStart(2, '0')}-01`;
      let tag = plusTage(erster, (wochentag - wochentagVon(erster) + 7) % 7);
      if (monatswoche === 5) {
        while (plusTage(tag, 7).slice(5, 7) === tag.slice(5, 7)) tag = plusTage(tag, 7);
      } else {
        tag = plusTage(tag, 7 * (monatswoche - 1));
      }
      if (tag > ende) break;
      if (tag >= start && tag.slice(5, 7) === erster.slice(5, 7)) daten.push(tag);
      monat++; if (monat > 12) { monat = 1; jahr++; }
      if (erster > ende) break;
    }
    return daten;
  }
  const schritt = rhythmus === 'vierzehntaegig' ? 14 : 7;
  let tag = plusTage(start, (wochentag - wochentagVon(start) + 7) % 7);
  while (tag <= ende && daten.length < 60) { daten.push(tag); tag = plusTage(tag, schritt); }
  return daten;
}
