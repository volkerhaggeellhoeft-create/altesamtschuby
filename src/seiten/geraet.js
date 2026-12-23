/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Was die installierte Handy-App vom Server braucht: Name und Symbole (Manifest) und die Offline-Seite.
// Beides trägt den Namen aus dem Pflegetool und kommt deshalb vom Programm statt aus dem Ordner public.
import { G } from '../lib/gemeinde.js';
import { html } from '../lib/html.js';

export function appManifest() {
  return new Response(JSON.stringify({
    _urheber: 'Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de. Geschenk an die Gemeinde Schuby, Urheberrecht bleibt beim Urheber, siehe LIZENZ.md.',
    id: '/', name: G.name, short_name: G.kurzname,
    description: `Veranstaltungen ${G.in} und Räume ${G.im} ansehen, anfragen und freigeben.`,
    lang: 'de', start_url: '/', scope: '/', display: 'standalone', background_color: '#F6F7F2', theme_color: '#FFFFFF',
    icons: [
      { src: '/symbole/app-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/symbole/app-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/symbole/app-maskierbar-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [{ name: 'Veranstaltungen', url: '/veranstaltungen' }, { name: 'Raum anfragen', url: '/buchen' }],
  }, null, 2), { headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate', 'X-Content-Type-Options': 'nosniff' } });
}

// Wird vom Service Worker auf dem Gerät gespeichert (public/sw.js) und ohne Verbindung angezeigt.
export function offlineSeite() {
  return new Response(html`<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="author" content="Volker Hagge Ellhöft, Schuby">
<meta name="theme-color" content="#FFFFFF">
<title>Keine Verbindung · ${G.name}</title>
<link rel="stylesheet" href="/app.css">
</head>
<body>
<header class="kopf"><div class="kopf-innen">
  <a class="marke" href="/">
    <img src="/wappen.png" alt="Wappen der ${G.gemeinde}" width="52" height="57">
    <span><span class="marke-name">${G.name}</span><span class="marke-zusatz">Raumverwaltung der ${G.gemeinde}</span></span>
  </a>
</div></header>
<main id="inhalt"><div class="karte schmal">
  <h1>Keine Verbindung</h1>
  <p>Das Handy ist gerade nicht mit dem Internet verbunden. Die Termine werden immer frisch geladen, damit Sie keinen veralteten Stand sehen.</p>
  <p>Wenn Sie gerade ein Formular abgeschickt haben, prüfen Sie bitte später, ob es angekommen ist.</p>
  <a class="knopf haupt" href="/">Erneut versuchen</a>
</div></main>
</body>
</html>`.s, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate', 'X-Content-Type-Options': 'nosniff' } });
}
