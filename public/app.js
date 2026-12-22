/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Läuft auf jeder Seite: Menüknopf am Handy, App-Installation, Service Worker.
// Ohne JavaScript bleibt das Menü einfach ausgeklappt, alle Funktionen gehen auch so.
document.documentElement.classList.add('js');

let installation = null;
function installationZeigen() {
  document.querySelectorAll('[data-installieren]').forEach((k) => { k.hidden = !installation; });
}
// Android (Chrome, Edge, Samsung Internet) meldet, dass die App installiert werden kann. Das iPhone kennt das nicht.
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installation = e; installationZeigen(); });
window.addEventListener('appinstalled', () => { installation = null; installationZeigen(); });

document.addEventListener('DOMContentLoaded', () => {
  const knopf = document.querySelector('.menue-knopf');
  const navi = document.getElementById('navi');
  if (knopf && navi) {
    const setzen = (offen) => { knopf.setAttribute('aria-expanded', String(offen)); navi.classList.toggle('offen', offen); };
    knopf.addEventListener('click', () => {
      const offen = knopf.getAttribute('aria-expanded') !== 'true';
      setzen(offen);
      if (offen) navi.querySelector('a')?.focus({ preventScroll: true });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && knopf.getAttribute('aria-expanded') === 'true') { setzen(false); knopf.focus(); }
    });
    // Tippen neben das Menü schließt es
    document.addEventListener('click', (e) => {
      if (knopf.getAttribute('aria-expanded') === 'true' && !navi.contains(e.target) && !knopf.contains(e.target)) setzen(false);
    });
  }
  // Anleitung auf /app: am iPhone zuerst das iPhone zeigen und nur die passende iOS-Version aufklappen
  const iphone = document.getElementById('anleitung-iphone');
  if (iphone && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
    document.getElementById('anleitung-android')?.before(iphone);
    const version = Number(navigator.userAgent.match(/Version\/(\d+)/)?.[1] || 0);
    const passend = version >= 27 ? '27' : version === 26 ? '26' : version ? '18' : '';
    if (passend) iphone.querySelectorAll('details[data-ios]').forEach((d) => { d.open = d.dataset.ios === passend; });
  }
  installationZeigen();
  document.querySelectorAll('[data-installieren]').forEach((k) => k.addEventListener('click', async () => {
    if (!installation) return;
    const frage = installation;
    installation = null;
    await frage.prompt();
    installationZeigen();
  }));
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}
