/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Hinweisseite für die alte Adresse nach dem Umzug.
export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    // Entfernt die alte Handy-App-Funktion von Geräten, auf denen sie noch installiert ist.
    if (pathname === '/sw.js') {
      return new Response(`self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((n) => Promise.all(n.map((k) => caches.delete(k)))).then(() => self.registration.unregister())));`,
      { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' } });
    }
    const ziel = env.NEUE_ADRESSE;
    return new Response(`<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Wir sind umgezogen</title>
<style>body{font:1.125rem/1.6 system-ui,sans-serif;max-width:36rem;margin:12vh auto;padding:0 1.25rem;color:#1d2a22}a{color:#1f6b3a;font-weight:700;overflow-wrap:anywhere}</style></head>
<body><h1>Wir sind umgezogen</h1><p>Die Seite von Treffpunkt Schuby hat eine neue Adresse:</p><p><a href="${ziel}">${ziel}</a></p>
<p>Haben Sie die App auf dem Handy installiert? Dann entfernen Sie bitte das alte Symbol und installieren Sie die App über die neue Adresse noch einmal.</p></body></html>`,
    { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  },
};
