// HTML-Bausteine. Alle Werte aus Datenbank oder Formular laufen über esc().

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

export function seite({ titel, inhalt, person = null, aktiv = '', umgebung = 'produktion', status = 200, kopfzeilen = {} }) {
  const navi = person
    ? html`
      ${person.darf('pflege.gebaeude') ? html`<a href="/pflege" ${aktiv === 'pflege' ? roh('aria-current="page"') : ''}>Pflegetool</a>` : ''}
      <span class="wer">${person.vorname} ${person.nachname}</span>
      <a href="/abmelden">Abmelden</a>`
    : html`<a href="/anmelden" ${aktiv === 'anmelden' ? roh('aria-current="page"') : ''}>Anmelden</a>`;

  const body = html`<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${titel} · Raumverwaltung Altes Amt Schuby</title>
<link rel="stylesheet" href="/app.css">
<link rel="icon" href="/wappen.png">
</head>
<body>
<a class="sprung" href="#inhalt">Zum Inhalt springen</a>
${umgebung === 'test' ? html`<div class="testband">Testsystem – keine echten Buchungen</div>` : ''}
<header class="kopf"><div class="kopf-innen">
  <a class="marke" href="/">
    <img src="/wappen.png" alt="Wappen der Gemeinde Schuby" width="52" height="57">
    <span><span class="marke-name">Altes Amt Schuby</span><span class="marke-zusatz">Raumverwaltung der Gemeinde Schuby</span></span>
  </a>
  <nav class="navi" aria-label="Hauptnavigation">${navi}</nav>
</div></header>
<main id="inhalt">${inhalt}</main>
<footer class="fuss"><div class="fuss-innen">
  <a href="/impressum">Impressum</a><a href="/datenschutz">Datenschutz</a><a href="/barrierefreiheit">Erklärung zur Barrierefreiheit</a>
</div></footer>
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
