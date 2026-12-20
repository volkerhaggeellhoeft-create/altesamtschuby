/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Sitzungen, Rechte und Schutz gegen gefälschte Formulare (CSRF).
import { zufall, sha256Hex, cookieLesen, cookieSetzen } from './sicherheit.js';

const COOKIE = 'sitzung';

export async function einstellung(env, schluessel, standard = '') {
  const z = await env.DB.prepare('SELECT wert FROM einstellung WHERE schluessel = ?').bind(schluessel).first();
  return z ? z.wert : standard;
}

export async function protokollieren(env, personId, tabelle, datensatzId, aktion, alt = null, neu = null) {
  await env.DB.prepare('INSERT INTO protokoll (person_id, tabelle, datensatz_id, aktion, alt, neu) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(personId ?? null, tabelle, datensatzId ?? null, aktion, alt ? JSON.stringify(alt) : null, neu ? JSON.stringify(neu) : null)
    .run();
}

export async function personMitRechten(env, personId) {
  const p = await env.DB.prepare('SELECT * FROM person WHERE id = ?').bind(personId).first();
  if (!p) return null;
  const rollen = (await env.DB.prepare(
    'SELECT r.schluessel FROM person_rolle pr JOIN rolle r ON r.id = pr.rolle_id WHERE pr.person_id = ?'
  ).bind(personId).all()).results.map((r) => r.schluessel);
  const rechte = new Set((await env.DB.prepare(
    `SELECT DISTINCT x.schluessel FROM person_rolle pr
       JOIN rolle_recht rr ON rr.rolle_id = pr.rolle_id
       JOIN recht x ON x.id = rr.recht_id
      WHERE pr.person_id = ?`
  ).bind(personId).all()).results.map((r) => r.schluessel));
  return { ...p, rollen, darf: (recht) => rechte.has(recht), hatRolle: (r) => rollen.includes(r) };
}

// Liest die Sitzung aus dem Cookie. Gibt { person, csrf } oder null zurück.
export async function sitzungLaden(request, env) {
  const wert = cookieLesen(request, COOKIE);
  if (!wert) return null;
  const s = await env.DB.prepare("SELECT * FROM sitzung WHERE token_hash = ? AND laeuft_ab > datetime('now')")
    .bind(await sha256Hex(wert)).first();
  if (!s) return null;
  const person = await personMitRechten(env, s.person_id);
  if (!person || person.status !== 'aktiv') return null;
  return { person, csrf: s.csrf };
}

export async function sitzungStarten(env, personId, sicher) {
  const wert = zufall(32);
  const stunden = Number(await einstellung(env, 'sitzung_stunden', '8'));
  await env.DB.prepare(`INSERT INTO sitzung (token_hash, person_id, csrf, laeuft_ab) VALUES (?, ?, ?, datetime('now', ?))`)
    .bind(await sha256Hex(wert), personId, zufall(24), `+${stunden} hours`).run();
  await env.DB.prepare("DELETE FROM sitzung WHERE laeuft_ab <= datetime('now')").run();
  return cookieSetzen(COOKIE, wert, { maxAlter: stunden * 3600, sicher });
}

export async function sitzungBeenden(request, env, sicher) {
  const wert = cookieLesen(request, COOKIE);
  if (wert) await env.DB.prepare('DELETE FROM sitzung WHERE token_hash = ?').bind(await sha256Hex(wert)).run();
  return cookieSetzen(COOKIE, '', { maxAlter: 0, sicher });
}

export function csrfPruefen(formular, sitzung) {
  return sitzung && formular.get('csrf') === sitzung.csrf;
}
