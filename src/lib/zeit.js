/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Datum und Uhrzeit. Alle Termine gelten in deutscher Zeit (Europe/Berlin).
const ZONE = 'Europe/Berlin';

const teile = (datum) => {
  const f = new Intl.DateTimeFormat('de-DE', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return Object.fromEntries(f.formatToParts(datum).map((p) => [p.type, p.value]));
};

// Heutiges Datum (JJJJ-MM-TT) und aktuelle Uhrzeit (HH:MM) in Schuby
export function jetzt() {
  const t = teile(new Date());
  return { datum: `${t.year}-${t.month}-${t.day}`, uhrzeit: `${t.hour}:${t.minute}` };
}

export const istDatum = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(Date.parse(`${s}T00:00:00Z`))
  && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
export const istUhrzeit = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s || '');

export function plusTage(datum, n) {
  const d = new Date(`${datum}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Montag der Woche
export function wochenbeginn(datum) {
  const wt = new Date(`${datum}T12:00:00Z`).getUTCDay(); // 0 = Sonntag
  return plusTage(datum, wt === 0 ? -6 : 1 - wt);
}

const WOCHENTAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

export function datumLang(datum) {
  const d = new Date(`${datum}T12:00:00Z`);
  return `${WOCHENTAGE[d.getUTCDay()]}, ${d.getUTCDate()}. ${MONATE[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
export function datumKurz(datum) {
  const [j, m, t] = datum.split('-');
  return `${t}.${m}.${j}`;
}
export function wochentagKurz(datum) {
  return WOCHENTAGE[new Date(`${datum}T12:00:00Z`).getUTCDay()].slice(0, 2);
}
// JJJJ-MM -> „Januar 2027“
export const monatLang = (monat) => `${MONATE[Number(monat.slice(5, 7)) - 1]} ${monat.slice(0, 4)}`;
export function monatKurz(datum) {
  return MONATE[Number(datum.slice(5, 7)) - 1].slice(0, 3).toUpperCase();
}

export const minuten = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

// Deutsche Ortszeit -> UTC im Kalenderformat 20270320T100000Z (für .ics-Dateien)
export function alsUtcIcs(datum, uhrzeit) {
  const naiv = Date.UTC(+datum.slice(0, 4), +datum.slice(5, 7) - 1, +datum.slice(8, 10), +uhrzeit.slice(0, 2), +uhrzeit.slice(3, 5));
  // Versatz der deutschen Zeit zu diesem Zeitpunkt ermitteln (Sommer-/Winterzeit)
  const t = teile(new Date(naiv));
  const alsBerlin = Date.UTC(+t.year, +t.month - 1, +t.day, +t.hour, +t.minute);
  const utc = new Date(naiv - (alsBerlin - naiv));
  return utc.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
}
