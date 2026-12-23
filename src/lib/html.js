/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// HTML-Bausteine. Alle Werte aus Datenbank oder Formular laufen über esc().

// Name von App und Webseite (Arbeitstitel). Steht auch in public/app.webmanifest und public/offline.html.
// Der Kurzname steht unter dem App-Symbol, dort ist nur Platz für etwa zwölf Zeichen.
export const APP_NAME = 'Treffpunkt Schuby';
export const APP_KURZNAME = 'Treffpunkt';

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Markiert fertiges HTML, damit es nicht noch einmal maskiert wird.
export class Roh { constructor(s) { this.s = s; } toString() { return this.s; } }
export const roh = (s) => new Roh(s);

// Template-Funktion: html`<p>${wert}</p>` maskiert wert, außer er ist Roh oder ein Array aus Roh.
export function html(teile, ...werte) {
  let aus = '';
  teile.forEach((t, i) => {
    aus += t;
    if (i < werte.length) aus += wandle(werte[i]);
  });
  return roh(aus);
}
function wandle(w) {
  if (w instanceof Roh) return w.s;
  if (Array.isArray(w)) return w.map(wandle).join('');
  if (w === null || w === undefined || w === false) return '';
  return esc(w);
}

const SICHERHEITSKOPF = {
  'Content-Type': 'text/html; charset=utf-8',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Cache-Control': 'no-store',
};

// Symbole der unteren Leiste am Handy (eigene Zeichnungen, 24 x 24)
const SYMBOLE = {
  termine: '<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4"/>',
  raeume: '<path d="M4 20V9.5L12 4l8 5.5V20z"/><path d="M9.5 20v-6h5v6"/>',
  anfragen: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/>',
  meine: '<path d="M7 4h10a2 2 0 0 1 2 2v14l-7-4-7 4V6a2 2 0 0 1 2-2z"/>',
  freigaben: '<circle cx="12" cy="12" r="8.5"/><path d="M8 12.5l2.8 2.8L16 9.5"/>',
  pflege: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  veranstaltungen: '<path d="M4 10v4h3l8 4.5v-13L7 10z"/><path d="M18.5 9.5a4 4 0 0 1 0 5"/>',
  ort: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  mehr: '<path d="M4 7h16M4 12h16M4 17h16"/>',
};
export const symbol = (name) => roh(`<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SYMBOLE[name]}</svg>`);

// Untere Leiste am Handy: Belegung, Veranstaltungen und die wichtigsten Ziele je Rolle, alles Weitere unter „Mehr“
function leiste(person, aktiv) {
  const ziele = [['/', 'Belegung', 'start', 'termine'], ['/veranstaltungen', 'Veranstaltungen', 'veranstaltungen', 'veranstaltungen']];
  const anfragen = person?.darf('termin.anfragen');
  const freigeben = person && (person.darf('termin.freigeben') || person.darf('registrierung.bewerten'));
  if (anfragen) ziele.push(['/buchen', 'Anfragen', 'buchen', 'anfragen']);
  if (freigeben) ziele.push(['/freigaben', 'Freigaben', 'freigaben', 'freigaben']);
  else if (anfragen) ziele.push(['/meine-termine', 'Meine', 'meine', 'meine']);
  if (person?.darf('pflege.gebaeude') && ziele.length < 4) ziele.push(['/pflege', 'Pflege', 'pflege', 'pflege']);
  if (ziele.length < 3) ziele.push(['/registrieren', 'Buchen', 'registrieren', 'anfragen']);
  return html`<nav class="leiste" aria-label="Schnellzugriff">
    ${ziele.map(([ort, text, schluessel, bild]) => html`<a href="${ort}" ${aktiv === schluessel ? roh('aria-current="page"') : ''}>${symbol(bild)}<span>${text}</span></a>`)}
    <button class="menue-knopf" type="button" aria-expanded="false" aria-controls="navi">${symbol('mehr')}<span>Mehr</span></button>
  </nav>`;
}

export function seite({ titel, inhalt, person = null, aktiv = '', umgebung = 'produktion', status = 200, kopfzeilen = {} }) {
  const punkt = (ort, text, schluessel) => html`<a href="${ort}" ${aktiv === schluessel ? roh('aria-current="page"') : ''}>${text}</a>`;
  const navi = html`
      ${punkt('/', 'Raumbelegung', 'start')}
      ${punkt('/veranstaltungen', 'Veranstaltungen', 'veranstaltungen')}
      ${person ? html`
        ${punkt('/raeume', 'Räume', 'raeume')}
        ${person.darf('termin.anfragen') ? punkt('/buchen', 'Raum anfragen', 'buchen') : ''}
        ${person.darf('termin.anfragen') ? punkt('/meine-termine', 'Meine Termine', 'meine') : ''}
        ${person.darf('termin.freigeben') || person.darf('registrierung.bewerten') ? punkt('/freigaben', 'Freigaben', 'freigaben') : ''}
        ${person.darf('termin.serie') ? punkt('/serien', 'Serien', 'serien') : ''}
        ${person.darf('termin.verlegen') ? punkt('/sperren', 'Sperren', 'sperren') : ''}
        ${person.darf('termin.alle_lesen') ? punkt('/statistik', 'Statistik', 'statistik') : ''}
        ${person.darf('pflege.gebaeude') ? punkt('/pflege', 'Pflegetool', 'pflege') : ''}
        <span class="wer">${person.vorname} ${person.nachname}</span>
        <a href="/abmelden">Abmelden</a>` : html`
        ${punkt('/newsletter', 'Newsletter', 'newsletter')}
        ${punkt('/registrieren', 'Zugang beantragen', 'registrieren')}
        <a class="anmelden-knopf" href="/anmelden" ${aktiv === 'anmelden' ? roh('aria-current="page"') : ''}>Anmelden</a>`}`;

  const body = html`<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="author" content="Volker Hagge Ellhöft, Schuby">
<title>${titel} · ${APP_NAME}</title>
<link rel="stylesheet" href="/app.css">
<link rel="icon" href="/wappen.png">
<link rel="manifest" href="/app.webmanifest">
<link rel="apple-touch-icon" href="/symbole/apple-180.png">
<meta name="apple-mobile-web-app-title" content="${APP_KURZNAME}">
<meta name="theme-color" content="#FFFFFF">
<script src="/app.js"></script>
</head>
<body>
<a class="sprung" href="#inhalt">Zum Inhalt springen</a>
${umgebung === 'test' ? html`<div class="testband">Testsystem – keine echten Buchungen</div>` : ''}
<header class="kopf"><div class="kopf-innen">
  <a class="marke" href="/">
    <img src="/wappen.png" alt="Wappen der Gemeinde Schuby" width="52" height="57">
    <span><span class="marke-name">${APP_NAME}</span><span class="marke-zusatz">Raumverwaltung der Gemeinde Schuby</span></span>
  </a>
  ${person || aktiv === 'anmelden' ? '' : html`<a class="kopf-anmelden" href="/anmelden">Anmelden</a>`}
  <nav class="navi" id="navi" aria-label="Hauptnavigation">${navi}</nav>
</div></header>
<main id="inhalt">${inhalt}</main>
<footer class="fuss"><div class="fuss-innen">
  <a href="/impressum">Impressum</a><a href="/datenschutz">Datenschutz</a><a href="/barrierefreiheit">Erklärung zur Barrierefreiheit</a><a href="/app">App fürs Handy</a>
  <span class="urheber">Software: Volker Hagge Ellhöft, Schuby</span>
</div></footer>
${leiste(person, aktiv)}
</body>
</html>`;
  return new Response(body.s, { status, headers: { ...SICHERHEITSKOPF, ...kopfzeilen } });
}

export function hinweis(art, text) {
  return text ? html`<div class="hinweis ${art}" role="${art === 'fehler' ? 'alert' : 'status'}">${text}</div>` : '';
}

export function weiter(ort, kopfzeilen = {}) {
  return new Response(null, { status: 303, headers: { Location: ort, ...kopfzeilen } });
}

export const verboten = (env, sitzung) => seite({ titel: 'Kein Zugriff', person: sitzung?.person, umgebung: env.UMGEBUNG, status: 403,
  inhalt: html`<div class="karte schmal"><h1>Kein Zugriff</h1><p>Für diese Seite fehlt Ihnen die Berechtigung.</p></div>` });

export const ungueltigesFormular = (env, sitzung) => seite({ titel: 'Formular abgelaufen', person: sitzung?.person, umgebung: env.UMGEBUNG, status: 400,
  inhalt: html`<div class="karte schmal"><h1>Formular abgelaufen</h1><p>Bitte laden Sie die Seite neu und versuchen Sie es noch einmal.</p></div>` });

// Mehrzeiligen Text aus dem Pflegetool als Absätze ausgeben (sicher maskiert)
export function absaetze(text) {
  return String(text || '').split(/\n\s*\n/).map((a) => a.trim()).filter(Boolean)
    .map((a) => html`<p>${a.split('\n').map((z, i) => (i ? html`<br>${z}` : html`${z}`))}</p>`);
}
