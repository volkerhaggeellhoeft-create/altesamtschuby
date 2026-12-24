/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Zeitgesteuerte Aufgaben (Cron): Mailausgang, Erinnerungen, Newsletter, Aufräumen.
import { gemeindeLaden } from './lib/gemeinde.js';
import { einstellung, protokollieren } from './lib/anmeldung.js';
import { mailSenden, mailVormerken, anRollen, ausgangAbarbeiten, mailKonfiguriert } from './lib/mail.js';
import { abgelaufeneZaehlerLoeschen } from './lib/begrenzung.js';
import { jetzt, plusTage } from './lib/zeit.js';
import { abmeldeLink } from './seiten/newsletter.js';

const AUSWAHL = `SELECT t.*, r.bezeichnung AS raum_name, g.bezeichnung AS gebaeude_name, v.name AS verein_name
  FROM termin t JOIN raum r ON r.id = t.raum_id JOIN gebaeude g ON g.id = r.gebaeude_id LEFT JOIN verein v ON v.id = t.verein_id`;

export async function taeglich(env) {
  const ergebnis = { offen: 0, erinnert: 0, material: 0, newsletter: 0 };
  const heute = jetzt().datum;
  const mitMail = mailKonfiguriert(env) && env.BASIS_URL;
  if (mailKonfiguriert(env) && !env.BASIS_URL) console.warn('BASIS_URL fehlt in wrangler.toml: zeitgesteuerte Mails werden nicht verschickt.');

  if (mitMail) {
    // 1. Offene Anfragen, die länger als die eingestellte Frist warten -> Gebäudemanager und Bürgermeisterin
    const tage = Number(await einstellung(env, 'erinnerung_offen_tage', '2'));
    if (tage > 0) {
      const anfragen = (await env.DB.prepare(`${AUSWAHL} WHERE t.status = 'geplant' AND t.datum >= ? AND t.erstellt_am <= datetime('now', ?) ORDER BY t.datum, t.beginn`)
        .bind(heute, `-${tage} days`).all()).results;
      if (anfragen.length) { await anRollen(env, ['gebaeudemanager', 'buergermeister'], { art: 'erinnerung_offen', anfragen, tage }); ergebnis.offen = anfragen.length; }
    }

    // 2. Erinnerung an die buchende Person vor dem Termin
    const vorlauf = Number(await einstellung(env, 'erinnerung_termin_tage', '1'));
    if (vorlauf > 0) {
      const termine = (await env.DB.prepare(`SELECT t.*, p.email, p.vorname, p.nachname FROM termin t JOIN person p ON p.id = t.bucher_id
          WHERE t.status = 'belegt' AND t.erinnert_am IS NULL AND t.datum BETWEEN ? AND ?`).bind(heute, plusTage(heute, vorlauf)).all()).results;
      for (const t of termine) {
        await mailSenden(env, { an: t.email, art: 'termin_erinnerung', person: t, termin: { id: t.id } });
        await env.DB.prepare(`UPDATE termin SET erinnert_am = datetime('now') WHERE id = ?`).bind(t.id).run();
        ergebnis.erinnert++;
      }
    }

    // 3. Tagesliste Zusatzmaterial -> Gebäudemanager und Bürgermeisterin
    if ((await einstellung(env, 'material_tagesliste', '1')) === '1') {
      const posten = (await env.DB.prepare(
        `SELECT t.id, t.titel, t.beginn, t.ende, t.kontakt_name, r.bezeichnung AS raum_name, tm.anzahl, m.bezeichnung AS material
           FROM termin t JOIN raum r ON r.id = t.raum_id JOIN termin_material tm ON tm.termin_id = t.id JOIN material m ON m.id = tm.material_id
          WHERE t.status = 'belegt' AND t.datum = ? ORDER BY t.beginn, r.bezeichnung, m.bezeichnung`
      ).bind(heute).all()).results;
      if (posten.length) { await anRollen(env, ['gebaeudemanager', 'buergermeister'], { art: 'material_heute', posten, datum: heute }); ergebnis.material = posten.length; }
    }

    // 4. Newsletter: neue öffentliche, freigegebene Raumtermine und Veranstaltungen an anderen Orten einmal am Tag gesammelt
    if ((await einstellung(env, 'newsletter_aktiv', '1')) === '1') {
      const raumtermine = (await env.DB.prepare(`${AUSWAHL} WHERE t.status = 'belegt' AND t.oeffentlich = 1 AND t.newsletter_am IS NULL AND t.datum >= ? ORDER BY t.datum, t.beginn`)
        .bind(heute).all()).results;
      const andere = (await env.DB.prepare(`SELECT x.id, x.titel, x.datum, x.beginn, x.ort AS raum_name, v.name AS verein_name FROM veranstaltung x JOIN verein v ON v.id = x.verein_id
          WHERE x.status = 'aktiv' AND x.newsletter_am IS NULL AND x.datum >= ?`).bind(heute).all()).results;
      const neue = [...raumtermine.map((t) => ({ ...t, raum_name: `${t.raum_name}, ${t.gebaeude_name}` })), ...andere].sort((a, b) => (a.datum + a.beginn).localeCompare(b.datum + b.beginn));
      if (neue.length) {
        const empfaenger = (await env.DB.prepare(`SELECT * FROM newsletter WHERE status = 'aktiv'`).all()).results;
        for (const n of empfaenger) {
          await mailVormerken(env, { an: n.email, art: 'newsletter_neu', termine: neue, abmeldeUrl: abmeldeLink(env, n) });
        }
        await env.DB.batch([
          ...raumtermine.map((t) => env.DB.prepare(`UPDATE termin SET newsletter_am = datetime('now') WHERE id = ?`).bind(t.id)),
          ...andere.map((x) => env.DB.prepare(`UPDATE veranstaltung SET newsletter_am = datetime('now') WHERE id = ?`).bind(x.id)),
        ]);
        ergebnis.newsletter = empfaenger.length;
        await protokollieren(env, null, 'newsletter', null, `Newsletter mit ${neue.length} Veranstaltung(en) an ${empfaenger.length} Empfänger vorgemerkt`);
      }
    }
  }

  // 4. Aufräumen (Datenschutz: nichts länger speichern als nötig)
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM newsletter WHERE status = 'offen' AND erstellt_am < datetime('now', '-48 hours')`),
    env.DB.prepare(`DELETE FROM registrierung WHERE status = 'email_offen' AND erstellt_am < datetime('now', '-7 days')`),
    env.DB.prepare(`DELETE FROM mail_ausgang WHERE status = 'gesendet' AND gesendet_am < datetime('now', '-30 days')`),
    env.DB.prepare(`DELETE FROM token WHERE laeuft_ab < datetime('now', '-7 days')`),
    env.DB.prepare(`DELETE FROM sitzung WHERE laeuft_ab < datetime('now')`),
  ]);
  return ergebnis;
}

export async function zeitgesteuert(event, env) {
  await gemeindeLaden(env);
  if (event.cron === '0 5 * * *') {
    const e = await taeglich(env);
    console.log('Täglicher Lauf:', JSON.stringify(e));
  }
  const a = await ausgangAbarbeiten(env);
  if (a.gesendet || a.fehler) console.log('Mailausgang:', JSON.stringify(a));
  await abgelaufeneZaehlerLoeschen(env);
}
