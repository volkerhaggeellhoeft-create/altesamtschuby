/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Service Worker der Handy-App.
// Gespeichert werden nur die Offline-Seite und feste Dateien (Gestaltung, Schriften, Wappen).
// Seiten mit Terminen oder persönlichen Daten werden nie auf dem Gerät abgelegt.
const SPEICHER = 'altes-amt-3';
const OFFLINE = '/offline';
const DATEIEN = ['/app.css', '/app.js', '/wappen.png', '/schriften/atkinson-400.woff2', '/schriften/atkinson-700.woff2', '/schriften/fira-condensed-700.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SPEICHER)
    .then((c) => c.addAll([OFFLINE, ...DATEIEN].map((u) => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((namen) => Promise.all(namen.filter((n) => n !== SPEICHER).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

// Der Name in der Offline-Seite ist im Pflegetool einstellbar. Deshalb einmal je Start des Service Workers neu holen.
let offlineAktuell = false;
function offlineErneuern() {
  if (offlineAktuell) return Promise.resolve();
  offlineAktuell = true;
  return fetch(new Request(OFFLINE, { cache: 'reload' }))
    .then((a) => (a.ok ? caches.open(SPEICHER).then((c) => c.put(OFFLINE, a)) : null))
    .catch(() => { offlineAktuell = false; });
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  // Seitenaufrufe und Formulare gehen immer ins Netz. Ohne Verbindung erscheint die Offline-Seite.
  if (request.mode === 'navigate') {
    e.respondWith(fetch(request).catch(() => caches.match(OFFLINE)));
    e.waitUntil(offlineErneuern());
    return;
  }
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !DATEIEN.includes(url.pathname)) return;
  // Feste Dateien: neueste Fassung aus dem Netz, sonst die gespeicherte.
  e.respondWith(fetch(request).then((antwort) => {
    if (antwort.ok) {
      const kopie = antwort.clone();
      e.waitUntil(caches.open(SPEICHER).then((c) => c.put(url.pathname, kopie)));
    }
    return antwort;
  }).catch(() => caches.match(url.pathname).then((g) => g || Response.error())));
});
