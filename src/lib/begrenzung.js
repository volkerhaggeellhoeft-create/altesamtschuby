/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Begrenzung massenhafter Anfragen (BSI, Maßnahme M9): zählt je Absender und Zeitraum in der Tabelle anfrage_zaehler.
import { sha256Hex } from './sicherheit.js';
import { html, seite, hinweis } from './html.js';

// Höchstzahl je Zeitraum. Großzügig, weil sich in einem WLAN mehrere Personen eine Adresse teilen.
const GRENZEN = {
  anmelden:        { max: 20, minuten: 15 }, // je Internetadresse, zusätzlich zur Sperre des einzelnen Kontos
  registrieren:    { max: 10, minuten: 60 }, // je Internetadresse, gezählt werden nur vollständige Anträge
  vergessen:       { max: 10, minuten: 60 }, // je Internetadresse
  vergessen_konto: { max: 3,  minuten: 60 }, // je Konto, egal von welcher Internetadresse
};

// IPv6-Anschlüsse bekommen ein ganzes /64-Netz, deshalb zählen dort nur die ersten vier Blöcke.
export function absender(request) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unbekannt';
  if (!ip.includes(':')) return ip;
  const [vorn, hinten] = ip.toLowerCase().split('::');
  const a = vorn ? vorn.split(':') : [];
  const b = hinten ? hinten.split(':') : [];
  const bloecke = hinten === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return bloecke.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':');
}

// Zählt eine Anfrage. Gibt false zurück, wenn die Höchstzahl erreicht ist. Dann wird auch nichts mehr geschrieben.
// Fehlt die Tabelle (Migration 0013 noch nicht eingespielt), bleibt die Seite benutzbar.
export async function erlaubt(env, art, wer) {
  const { max, minuten } = GRENZEN[art];
  try {
    const z = await env.DB.prepare(
      `INSERT INTO anfrage_zaehler (schluessel, anzahl, laeuft_ab) VALUES (?1, 1, datetime('now', ?2))
         ON CONFLICT (schluessel) DO UPDATE SET
           anzahl = CASE WHEN laeuft_ab <= datetime('now') THEN 1 ELSE anzahl + 1 END,
           laeuft_ab = CASE WHEN laeuft_ab <= datetime('now') THEN excluded.laeuft_ab ELSE laeuft_ab END
         WHERE anzahl < ?3 OR laeuft_ab <= datetime('now')
       RETURNING anzahl`
    ).bind(await sha256Hex(`${art}|${wer}`), `+${minuten} minutes`, max).first();
    if (!z) console.warn(`Begrenzung erreicht: ${art}`);
    return !!z;
  } catch (e) {
    console.error('Begrenzung nicht verfügbar:', e);
    return true;
  }
}

export function zuVieleAnfragen(env, art, sitzung) {
  const { minuten } = GRENZEN[art];
  const antwort = seite({ titel: 'Zu viele Anfragen', person: sitzung?.person, umgebung: env.UMGEBUNG, status: 429, inhalt: html`
    <div class="karte schmal"><h1>Zu viele Anfragen</h1>
      ${hinweis('fehler', 'Von Ihrem Internetanschluss kamen in kurzer Zeit sehr viele Anfragen.')}
      <p>Zum Schutz der Seite machen wir eine Pause. Bitte versuchen Sie es in spätestens ${minuten} Minuten noch einmal.</p>
      <a class="knopf" href="/">Zur Startseite</a></div>` });
  antwort.headers.set('Retry-After', String(minuten * 60));
  return antwort;
}

export async function abgelaufeneZaehlerLoeschen(env) {
  try {
    await env.DB.prepare(`DELETE FROM anfrage_zaehler WHERE laeuft_ab <= datetime('now')`).run();
  } catch (e) {
    console.error('Zähler nicht gelöscht:', e);
  }
}
