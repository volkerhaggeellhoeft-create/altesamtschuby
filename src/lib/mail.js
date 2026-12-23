/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Mailversand über das Gmail-Konto des Alten Amts (SMTP mit App-Passwort).
// Solange kein App-Passwort hinterlegt ist, gibt mailSenden false zurück; die Seiten zeigen im Testsystem
// die Links dann direkt an. Schlägt ein Versand fehl, kommt die Mail in den Mailausgang und wird
// zeitgesteuert erneut versucht.
import { G } from './gemeinde.js';
import { SmtpVerbindung } from './smtp.js';
import { mailBauen } from './mime.js';
import { vorlage, darstellen } from './vorlagen.js';
import { einstellung } from './anmeldung.js';

const MAX_VERSUCHE = 5;

export const mailKonfiguriert = (env) => !!(env.SMTP_HOST && env.SMTP_BENUTZER && env.SMTP_PASSWORT);

const verbindung = (env) => new SmtpVerbindung({
  host: env.SMTP_HOST, port: env.SMTP_PORT || 465, tls: env.SMTP_TLS !== 'aus',
  benutzer: env.SMTP_BENUTZER, passwort: env.SMTP_PASSWORT,
});

// Baut die fertige Mail (MIME) aus einer Nachricht { an, art, ...Daten }
export async function mailErzeugen(env, n) {
  const v = await vorlage(env, n);
  const { html, text } = await darstellen(env, v);
  return mailBauen({
    vonName: await einstellung(env, 'mail_absender_name', G.gebaeudeLang), vonAdresse: env.SMTP_BENUTZER,
    an: n.an, antwortAn: v.antwortAn, betreff: v.betreff, text, html, ics: v.ics,
    icsMethode: v.ics && v.ics.includes('METHOD:CANCEL') ? 'CANCEL' : 'PUBLISH', abmeldeUrl: v.abmeldeUrl,
  });
}

async function vormerken(env, an, roh, art, fehler = '', versuche = 0) {
  await env.DB.prepare('INSERT INTO mail_ausgang (an, roh, art, versuche, fehler) VALUES (?, ?, ?, ?, ?)')
    .bind(an, roh, art, versuche, String(fehler).slice(0, 500)).run();
}

// Sofort senden. Rückgabe true = verschickt oder zur Wiederholung vorgemerkt, false = Mail nicht eingerichtet.
export async function mailSenden(env, n) {
  if (!mailKonfiguriert(env) || !n.an) return false;
  const roh = await mailErzeugen(env, n);
  const s = verbindung(env);
  try {
    await s.oeffnen();
    await s.senden(env.SMTP_BENUTZER, n.an, roh);
    return true;
  } catch (e) {
    console.error('Mailversand fehlgeschlagen, wird wiederholt:', e?.message || e);
    await vormerken(env, n.an, roh, n.art, e?.message || e, 1);
    return true;
  } finally {
    await s.schliessen();
  }
}

// Für viele Empfänger (Newsletter): nur vormerken, der Versand läuft zeitgesteuert.
export async function mailVormerken(env, n) {
  if (!mailKonfiguriert(env) || !n.an) return false;
  await vormerken(env, n.an, await mailErzeugen(env, n), n.art);
  return true;
}

// Arbeitet den Mailausgang ab (zeitgesteuert alle 10 Minuten)
export async function ausgangAbarbeiten(env, max = 25) {
  if (!mailKonfiguriert(env)) return { gesendet: 0, fehler: 0 };
  const offen = (await env.DB.prepare(`SELECT * FROM mail_ausgang WHERE status = 'offen' ORDER BY id LIMIT ?`).bind(max).all()).results;
  if (!offen.length) return { gesendet: 0, fehler: 0 };
  let gesendet = 0, fehler = 0;
  const s = verbindung(env);
  try {
    await s.oeffnen();
    for (const m of offen) {
      try {
        await s.senden(env.SMTP_BENUTZER, m.an, m.roh);
        await env.DB.prepare(`UPDATE mail_ausgang SET status = 'gesendet', gesendet_am = datetime('now'), versuche = versuche + 1, roh = '' WHERE id = ?`).bind(m.id).run();
        gesendet++;
      } catch (e) {
        fehler++;
        await env.DB.prepare(`UPDATE mail_ausgang SET versuche = versuche + 1, fehler = ?, status = CASE WHEN versuche + 1 >= ? THEN 'fehler' ELSE 'offen' END WHERE id = ?`)
          .bind(String(e?.message || e).slice(0, 500), MAX_VERSUCHE, m.id).run();
        if (/Verbindung|Zeitüberschreitung/.test(String(e?.message))) break; // Verbindung weg: im nächsten Lauf weiter
      }
    }
  } catch (e) {
    console.error('Mailserver nicht erreichbar:', e?.message || e);
  } finally {
    await s.schliessen();
  }
  return { gesendet, fehler };
}

// Schickt eine Nachricht an alle aktiven Personen mit einer der Rollen (z. B. Gebäudemanager und Bürgermeisterin).
export async function anRollen(env, rollen, nachricht) {
  const platz = rollen.map(() => '?').join(', ');
  const empfaenger = (await env.DB.prepare(
    `SELECT DISTINCT p.* FROM person p JOIN person_rolle pr ON pr.person_id = p.id JOIN rolle r ON r.id = pr.rolle_id
      WHERE p.status = 'aktiv' AND r.schluessel IN (${platz})`
  ).bind(...rollen).all()).results;
  let alle = true;
  for (const p of empfaenger) alle = (await mailSenden(env, { ...nachricht, an: p.email, person: p })) && alle;
  return alle && empfaenger.length > 0;
}
