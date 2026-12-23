/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Newsletter: Anmeldung mit Bestätigungslink (Double-Opt-in), Abbestellen über den Link in jeder Mail
// oder über die Seite /newsletter/abbestellen, die diesen Link per Mail schickt.
import { G } from '../lib/gemeinde.js';
import { html, seite, hinweis } from '../lib/html.js';
import { zufall, sha256Hex } from '../lib/sicherheit.js';
import { protokollieren } from '../lib/anmeldung.js';
import { mailSenden, mailKonfiguriert } from '../lib/mail.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Dieselbe Mail geht an dieselbe Adresse höchstens alle 5 Minuten, egal wie oft das Formular abgeschickt wird.
const SPERRE = `datetime('now', '-5 minutes')`;

export const abmeldeLink = (env, n) => `${env.BASIS_URL}/newsletter/abmelden?id=${n.id}&s=${encodeURIComponent(n.abmelde_schluessel)}`;

const KEINE_MAIL = html`<p class="leise">Keine Mail da? Bitte sehen Sie auch im Spam-Ordner nach. Nach fünf Minuten können Sie es noch einmal versuchen.</p>`;

// Im Testsystem ohne Mailversand steht der Link direkt auf der Seite.
const testLink = (env, link, text) => (link && !mailKonfiguriert(env) && env.UMGEBUNG === 'test'
  ? html`<p class="hinweis info">Testsystem: Mailversand nicht eingerichtet. Link: <a href="${link}">${text}</a></p>` : '');

export function newsletterKasten() {
  return html`<section class="karte newsletter-kasten" id="newsletter" aria-labelledby="h-newsletter">
    <div><h2 id="h-newsletter">Nichts verpassen</h2>
      <p class="leise">Neue öffentliche Veranstaltungen ${G.in} einmal am Tag per E-Mail. Abbestellen geht jederzeit.</p></div>
    <div class="newsletter-wege"><a class="knopf gross" href="/newsletter">Newsletter abonnieren</a>
      <a href="/newsletter/abbestellen">Newsletter abbestellen</a></div>
  </section>`;
}

function formular(email = '', fehler = '', ff = {}) {
  return html`<div class="karte schmal"><h1>Newsletter abonnieren</h1>
    <p>Sie bekommen einmal am Tag eine E-Mail, wenn neue öffentliche Veranstaltungen ${G.in} eingetragen wurden. An Tagen ohne neue Veranstaltungen kommt keine Mail.</p>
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
    </form></div>
    <section class="karte schmal" aria-labelledby="h-abbestellen"><h2 id="h-abbestellen">Schon angemeldet?</h2>
      <p>Sie möchten keine Mails mehr bekommen? Hier können Sie sich wieder austragen.</p>
      <p><a class="knopf" href="/newsletter/abbestellen">Newsletter abbestellen</a></p></section>`;
}

export async function newsletterSeite(request, env, sitzung) {
  return seite({ titel: 'Newsletter', person: sitzung?.person, aktiv: 'newsletter', umgebung: env.UMGEBUNG, inhalt: formular() });
}

export async function newsletterAnmelden(request, env, sitzung, ctx) {
  const f = await request.formData();
  const email = String(f.get('email') || '').trim();
  const ff = {};
  if (!EMAIL.test(email) || email.length > 200) ff.email = 'Bitte geben Sie eine gültige E-Mail-Adresse an.';
  if (f.get('datenschutz') !== '1') ff.datenschutz = 'Ohne Ihr Einverständnis können wir Ihnen keinen Newsletter schicken.';
  if (Object.keys(ff).length) {
    return seite({ titel: 'Newsletter', person: sitzung?.person, aktiv: 'newsletter', umgebung: env.UMGEBUNG, status: 400, inhalt: formular(email, 'Bitte prüfen Sie Ihre Angaben.', ff) });
  }
  let link = '';
  if (!String(f.get('webseite') || '')) {
    const da = await env.DB.prepare(`SELECT *, erstellt_am > ${SPERRE} AS bestaetigung_eben, hinweis_am > ${SPERRE} AS hinweis_eben FROM newsletter WHERE email = ?`).bind(email).first();
    if (da?.status === 'aktiv') {
      // Schon angemeldet: Das steht nur in der Mail, nicht auf der Seite. Sonst könnte jeder nachsehen, wer den Newsletter bezieht.
      if (!da.hinweis_eben) {
        await env.DB.prepare(`UPDATE newsletter SET hinweis_am = datetime('now') WHERE id = ?`).bind(da.id).run();
        ctx.waitUntil(mailSenden(env, { an: da.email, art: 'newsletter_schon_angemeldet', abmeldeUrl: abmeldeLink(env, da) }));
      }
    } else if (!da?.bestaetigung_eben) {
      const token = zufall(32);
      if (da) {
        await env.DB.prepare(`UPDATE newsletter SET bestaetigung_hash = ?, erstellt_am = datetime('now'), datenschutz_am = datetime('now') WHERE id = ?`).bind(await sha256Hex(token), da.id).run();
      } else {
        await env.DB.prepare(`INSERT INTO newsletter (email, bestaetigung_hash, abmelde_schluessel, datenschutz_am) VALUES (?, ?, ?, datetime('now'))`)
          .bind(email, await sha256Hex(token), zufall(24)).run();
      }
      link = `${env.BASIS_URL}/newsletter/bestaetigen?token=${encodeURIComponent(token)}`;
      ctx.waitUntil(mailSenden(env, { an: email, art: 'newsletter_bestaetigen', link }));
    }
  }
  return seite({ titel: 'Newsletter', person: sitzung?.person, aktiv: 'newsletter', umgebung: env.UMGEBUNG, inhalt: html`
    <div class="karte schmal"><h1>Bitte schauen Sie in Ihr Postfach</h1>
      <p>Wir haben eine E-Mail an ${email} geschickt.</p>
      <ul><li><strong>Neu dabei?</strong> Klicken Sie in der Mail auf „Anmeldung bestätigen“. Erst dann ist die Anmeldung aktiv. Der Link gilt 48 Stunden.</li>
        <li><strong>Schon angemeldet?</strong> Dann steht das in der Mail und Sie müssen nichts tun. Sie bekommen den Newsletter weiterhin nur einmal.</li></ul>
      ${KEINE_MAIL}${testLink(env, link, 'Anmeldung bestätigen')}</div>` });
}

export async function newsletterBestaetigen(request, env, sitzung) {
  const token = new URL(request.url).searchParams.get('token') || '';
  const n = token && await env.DB.prepare(
    `SELECT * FROM newsletter WHERE bestaetigung_hash = ? AND status = 'offen' AND erstellt_am > datetime('now', '-48 hours')`
  ).bind(await sha256Hex(token)).first();
  if (!n) {
    return seite({ titel: 'Link ungültig', person: sitzung?.person, umgebung: env.UMGEBUNG, status: 410, inhalt: html`
      <div class="karte schmal"><h1>Link nicht mehr gültig</h1><p>Haben Sie Ihre Anmeldung schon bestätigt? Dann sind Sie angemeldet und müssen nichts weiter tun.</p>
        <p>Sonst ist der Link abgelaufen. Bitte melden Sie sich dann noch einmal an.</p><a class="knopf" href="/newsletter">Zur Anmeldung</a></div>` });
  }
  await env.DB.prepare(`UPDATE newsletter SET status = 'aktiv', bestaetigt_am = datetime('now'), bestaetigung_hash = NULL WHERE id = ?`).bind(n.id).run();
  await protokollieren(env, null, 'newsletter', n.id, 'Anmeldung bestätigt');
  return seite({ titel: 'Newsletter', person: sitzung?.person, umgebung: env.UMGEBUNG, inhalt: html`
    <div class="karte schmal">${hinweis('ok', 'Ihre Anmeldung zum Newsletter ist bestätigt.')}
      <p>Sie hören von uns, sobald neue Veranstaltungen eingetragen sind. Jede Mail enthält einen Link zum Abbestellen. Austragen können Sie sich auch jederzeit <a href="/newsletter/abbestellen">hier auf der Seite</a>.</p>
      <a class="knopf" href="/veranstaltungen">Zu den Veranstaltungen</a></div>` });
}

// Abbestellen ohne Newsletter-Mail: Adresse eingeben, der Link zum Abbestellen kommt per Mail.
// So kann niemand eine fremde Adresse austragen, und die Seite verrät nicht, ob eine Adresse angemeldet ist.
function abbestellFormular(email = '', fehler = '') {
  return html`<div class="karte schmal"><h1>Newsletter abbestellen</h1>
    <p>Geben Sie die E-Mail-Adresse an, an die der Newsletter geht. Sie bekommen eine Mail mit einem Link, mit dem Sie sich austragen.</p>
    <form method="post" action="/newsletter/abbestellen" novalidate>
      <div class="feld"><label for="email">E-Mail-Adresse</label>
        <input id="email" name="email" type="email" autocomplete="email" required value="${email}" ${fehler ? html`aria-invalid="true" aria-describedby="email-fehler"` : ''}>
        ${fehler ? html`<span class="fehlertext" id="email-fehler" role="alert">${fehler}</span>` : ''}</div>
      <p><button class="knopf haupt" type="submit">Link zum Abbestellen schicken</button></p>
    </form></div>`;
}

export async function newsletterAbbestellen(request, env, sitzung, ctx) {
  const zeigen = (inhalt, status = 200) => seite({ titel: 'Newsletter abbestellen', person: sitzung?.person, aktiv: 'newsletter', umgebung: env.UMGEBUNG, status, inhalt });
  if (request.method !== 'POST') return zeigen(abbestellFormular());
  const email = String((await request.formData()).get('email') || '').trim();
  if (!EMAIL.test(email) || email.length > 200) return zeigen(abbestellFormular(email, 'Bitte geben Sie eine gültige E-Mail-Adresse an.'), 400);
  const n = await env.DB.prepare(`SELECT *, abmeldelink_am > ${SPERRE} AS link_eben FROM newsletter WHERE email = ?`).bind(email).first();
  if (n && !n.link_eben) {
    await env.DB.prepare(`UPDATE newsletter SET abmeldelink_am = datetime('now') WHERE id = ?`).bind(n.id).run();
    ctx.waitUntil(mailSenden(env, { an: n.email, art: 'newsletter_abbestellen', link: abmeldeLink(env, n) }));
  }
  return zeigen(html`<div class="karte schmal"><h1>Bitte schauen Sie in Ihr Postfach</h1>
    <p>Wenn ${email} für den Newsletter angemeldet ist, haben wir eine Mail mit einem Link zum Abbestellen dorthin geschickt.</p>
    <p>Klicken Sie in der Mail auf „Newsletter abbestellen“. Danach ist Ihre Adresse gelöscht.</p>
    ${KEINE_MAIL}${testLink(env, n && abmeldeLink(env, n), 'Newsletter abbestellen')}</div>`);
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
      // Auch vorgemerkte Newsletter-Mails und die Adresse im Mailausgang entfernen
      await env.DB.batch([
        env.DB.prepare('DELETE FROM newsletter WHERE id = ?').bind(n.id),
        env.DB.prepare(`DELETE FROM mail_ausgang WHERE an = ? COLLATE NOCASE AND art LIKE 'newsletter%'`).bind(n.email),
      ]);
      await protokollieren(env, null, 'newsletter', n.id, 'abgemeldet, Adresse gelöscht');
    }
    return fertig();
  }
  if (!n) {
    return seite({ titel: 'Link nicht mehr gültig', person: sitzung?.person, umgebung: env.UMGEBUNG, status: 410, inhalt: html`
      <div class="karte schmal"><h1>Link nicht mehr gültig</h1><p>Wahrscheinlich haben Sie den Newsletter schon abbestellt. Dann ist Ihre Adresse gelöscht und Sie müssen nichts weiter tun.</p>
        <p>Kommen trotzdem noch Mails? Dann fordern Sie bitte einen neuen Link an.</p><a class="knopf" href="/newsletter/abbestellen">Newsletter abbestellen</a></div>` });
  }
  return seite({ titel: 'Newsletter abbestellen', person: sitzung?.person, umgebung: env.UMGEBUNG, inhalt: html`
    <div class="karte schmal"><h1>Newsletter abbestellen</h1>
      <p>Möchten Sie den Newsletter für ${n.email} abbestellen? Ihre Adresse wird dann gelöscht.</p>
      <form method="post" action="/newsletter/abmelden"><input type="hidden" name="id" value="${n.id}"><input type="hidden" name="s" value="${schluessel}">
        <button class="knopf haupt" type="submit">Ja, abbestellen</button></form></div>` });
}
