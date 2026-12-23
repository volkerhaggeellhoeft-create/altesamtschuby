/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Newsletter: Anmeldung mit Bestätigungslink (Double-Opt-in), Abmeldung über den Link in jeder Mail.
import { html, seite, hinweis } from '../lib/html.js';
import { zufall, sha256Hex } from '../lib/sicherheit.js';
import { protokollieren } from '../lib/anmeldung.js';
import { mailSenden } from '../lib/mail.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function newsletterKasten() {
  return html`<section class="karte newsletter-kasten" id="newsletter" aria-labelledby="h-newsletter">
    <div><h2 id="h-newsletter">Nichts verpassen</h2>
      <p class="leise">Neue öffentliche Veranstaltungen in Schuby einmal am Tag per E-Mail. Abbestellen geht jederzeit mit einem Klick.</p></div>
    <a class="knopf gross" href="/newsletter">Newsletter abonnieren</a>
  </section>`;
}

function formular(email = '', fehler = '', ff = {}) {
  return html`<div class="karte schmal"><h1>Newsletter abonnieren</h1>
    <p>Sie bekommen einmal am Tag eine E-Mail, wenn neue öffentliche Veranstaltungen in Schuby eingetragen wurden. An Tagen ohne neue Veranstaltungen kommt keine Mail.</p>
    ${hinweis('fehler', fehler)}
    <form method="post" action="/newsletter" novalidate>
      <div class="feld"><label for="email">E-Mail-Adresse</label>
        <input id="email" name="email" type="email" autocomplete="email" required value="${email}" ${ff.email ? html`aria-invalid="true" aria-describedby="email-fehler"` : ''}>
        ${ff.email ? html`<span class="fehlertext" id="email-fehler">${ff.email}</span>` : ''}</div>
      <label class="haken"><input type="checkbox" name="datenschutz" value="1" required ${ff.datenschutz ? html`aria-invalid="true" aria-describedby="ds-fehler"` : ''}>
        <span>Ich bin einverstanden, dass meine E-Mail-Adresse für den Newsletter gespeichert wird. Mehr dazu in den <a href="/datenschutz" target="_blank" rel="noopener">Datenschutzhinweisen</a>.</span></label>
      ${ff.datenschutz ? html`<span class="fehlertext" id="ds-fehler">${ff.datenschutz}</span>` : ''}
      <div class="honig" aria-hidden="true"><label for="webseite">Bitte leer lassen</label><input id="webseite" name="webseite" type="text" tabindex="-1" autocomplete="off"></div>
      <p><button class="knopf haupt" type="submit">Anmelden</button></p>
    </form></div>`;
}

export async function newsletterSeite(request, env, sitzung) {
  return seite({ titel: 'Newsletter', person: sitzung?.person, aktiv: 'newsletter', umgebung: env.UMGEBUNG, inhalt: formular() });
}

export async function newsletterAnmelden(request, env, sitzung) {
  const f = await request.formData();
  const email = String(f.get('email') || '').trim();
  const ff = {};
  if (!EMAIL.test(email) || email.length > 200) ff.email = 'Bitte geben Sie eine gültige E-Mail-Adresse an.';
  if (f.get('datenschutz') !== '1') ff.datenschutz = 'Ohne Ihr Einverständnis können wir Ihnen keinen Newsletter schicken.';
  if (Object.keys(ff).length) {
    return seite({ titel: 'Newsletter', person: sitzung?.person, aktiv: 'newsletter', umgebung: env.UMGEBUNG, status: 400, inhalt: formular(email, 'Bitte prüfen Sie Ihre Angaben.', ff) });
  }
  let zusatz = '';
  if (!String(f.get('webseite') || '')) {
    const da = await env.DB.prepare('SELECT * FROM newsletter WHERE email = ?').bind(email).first();
    // Bereits bestätigte Adressen bekommen keine neue Mail; die Antwort ist trotzdem gleich.
    if (!da || da.status === 'offen') {
      const token = zufall(32);
      if (da) {
        await env.DB.prepare(`UPDATE newsletter SET bestaetigung_hash = ?, erstellt_am = datetime('now'), datenschutz_am = datetime('now') WHERE id = ?`).bind(await sha256Hex(token), da.id).run();
      } else {
        await env.DB.prepare(`INSERT INTO newsletter (email, bestaetigung_hash, abmelde_schluessel, datenschutz_am) VALUES (?, ?, ?, datetime('now'))`)
          .bind(email, await sha256Hex(token), zufall(24)).run();
      }
      const link = `${env.BASIS_URL}/newsletter/bestaetigen?token=${encodeURIComponent(token)}`;
      const verschickt = await mailSenden(env, { an: email, art: 'newsletter_bestaetigen', link });
      if (!verschickt && env.UMGEBUNG === 'test') zusatz = html`<p class="hinweis info">Testsystem: Mailversand nicht eingerichtet. Link: <a href="${link}">Anmeldung bestätigen</a></p>`;
    }
  }
  return seite({ titel: 'Newsletter', person: sitzung?.person, aktiv: 'newsletter', umgebung: env.UMGEBUNG, inhalt: html`
    <div class="karte schmal"><h1>Fast geschafft</h1>
      <p>Wir haben Ihnen eine E-Mail mit einem Bestätigungslink geschickt. Erst wenn Sie ihn anklicken, ist die Anmeldung aktiv. Der Link gilt 48 Stunden.</p>${zusatz}</div>` });
}

export async function newsletterBestaetigen(request, env, sitzung) {
  const token = new URL(request.url).searchParams.get('token') || '';
  const n = token && await env.DB.prepare(
    `SELECT * FROM newsletter WHERE bestaetigung_hash = ? AND status = 'offen' AND erstellt_am > datetime('now', '-48 hours')`
  ).bind(await sha256Hex(token)).first();
  if (!n) {
    return seite({ titel: 'Link ungültig', person: sitzung?.person, umgebung: env.UMGEBUNG, status: 410, inhalt: html`
      <div class="karte schmal"><h1>Link nicht mehr gültig</h1><p>Der Link ist abgelaufen oder wurde schon benutzt.</p><a class="knopf" href="/newsletter">Erneut anmelden</a></div>` });
  }
  await env.DB.prepare(`UPDATE newsletter SET status = 'aktiv', bestaetigt_am = datetime('now'), bestaetigung_hash = NULL WHERE id = ?`).bind(n.id).run();
  await protokollieren(env, null, 'newsletter', n.id, 'Anmeldung bestätigt');
  return seite({ titel: 'Newsletter', person: sitzung?.person, umgebung: env.UMGEBUNG, inhalt: html`
    <div class="karte schmal">${hinweis('ok', 'Ihre Anmeldung zum Newsletter ist bestätigt.')}
      <p>Sie hören von uns, sobald neue Veranstaltungen eingetragen sind. Jede Mail enthält einen Link zum Abbestellen.</p>
      <a class="knopf" href="/veranstaltungen">Zu den Veranstaltungen</a></div>` });
}

// Abmelden: GET zeigt eine Bestätigung (damit Link-Vorschauen nicht versehentlich abmelden),
// POST meldet ab – auch als Ein-Klick-Abmeldung direkt aus dem Mailprogramm.
export async function newsletterAbmelden(request, env, sitzung) {
  const url = new URL(request.url);
  let id = url.searchParams.get('id') || '';
  let schluessel = url.searchParams.get('s') || '';
  if (request.method === 'POST') {
    const f = await request.formData().catch(() => null);
    id = id || String(f?.get('id') || '');
    schluessel = schluessel || String(f?.get('s') || '');
  }
  const n = /^\d+$/.test(id) && schluessel
    ? await env.DB.prepare('SELECT * FROM newsletter WHERE id = ? AND abmelde_schluessel = ?').bind(Number(id), schluessel).first() : null;
  const fertig = () => seite({ titel: 'Newsletter abbestellt', person: sitzung?.person, umgebung: env.UMGEBUNG, inhalt: html`
    <div class="karte schmal">${hinweis('ok', 'Der Newsletter ist abbestellt. Ihre E-Mail-Adresse ist gelöscht.')}<a class="knopf" href="/veranstaltungen">Zu den Veranstaltungen</a></div>` });
  if (request.method === 'POST') {
    if (n) {
      await env.DB.prepare('DELETE FROM newsletter WHERE id = ?').bind(n.id).run();
      await protokollieren(env, null, 'newsletter', n.id, 'abgemeldet, Adresse gelöscht');
    }
    return fertig();
  }
  if (!n) return fertig();
  return seite({ titel: 'Newsletter abbestellen', person: sitzung?.person, umgebung: env.UMGEBUNG, inhalt: html`
    <div class="karte schmal"><h1>Newsletter abbestellen</h1>
      <p>Möchten Sie den Newsletter für ${n.email} abbestellen? Ihre Adresse wird dann gelöscht.</p>
      <form method="post" action="/newsletter/abmelden"><input type="hidden" name="id" value="${n.id}"><input type="hidden" name="s" value="${schluessel}">
        <button class="knopf haupt" type="submit">Ja, abbestellen</button></form></div>` });
}
