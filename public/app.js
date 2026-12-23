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
  // Raumbelegung und Veranstaltungen: Auswahl geändert, dann die Liste sofort austauschen, ohne die Seite neu zu laden.
  // Klappt das nicht, wird die Seite ganz normal aufgerufen.
  const wahl = document.querySelector('[data-auswahl]');
  if (wahl) {
    let laufend = null;
    wahl.addEventListener('change', async (e) => {
      laufend?.abort();
      const abruf = laufend = new AbortController();
      const angaben = new URLSearchParams(new FormData(wahl));
      if (e.target.id === 'gebaeude' || !angaben.get('raum')) angaben.delete('raum'); // neues Gebäude: wieder alle Räume
      [...angaben].forEach(([k, w]) => { if (!w) angaben.delete(k); });
      const seite = wahl.getAttribute('action');
      const adresse = `${angaben}` ? `${seite}?${angaben}` : seite;
      const teile = document.querySelectorAll('[data-ansicht]');
      teile.forEach((t) => t.setAttribute('aria-busy', 'true'));
      try {
        const antwort = await fetch(adresse, { signal: abruf.signal });
        if (!antwort.ok) throw new Error(antwort.status);
        const neu = new DOMParser().parseFromString(await antwort.text(), 'text/html');
        const paare = [...teile].map((t) => [t, neu.querySelector(`[data-ansicht="${t.dataset.ansicht}"]`)]);
        if (paare.some(([, n]) => !n)) throw new Error('unvollständig');
        const imRaumfeld = document.activeElement?.id === 'raum';
        paare.forEach(([alt, n]) => alt.replaceWith(n));
        if (imRaumfeld) document.getElementById('raum')?.focus({ preventScroll: true });
        history.replaceState(null, '', adresse);
        const name = [...wahl.querySelectorAll('select')].map((s) => s.selectedOptions[0].text).join(', ');
        wahl.querySelector('[role="status"]').textContent = `Angezeigt: ${name}`;
      } catch {
        if (!abruf.signal.aborted) location.assign(adresse);
      }
    });
  }
  // Zugang beantragen: Das Namensfeld für einen neuen Verein erscheint nur, wenn „Neuer Verein“ gewählt ist.
  const vereinswahl = document.getElementById('verein_id');
  const neuerVerein = document.querySelector('[data-neuer-verein]');
  if (vereinswahl && neuerVerein) {
    const zeigen = () => {
      const neu = vereinswahl.value === 'neu';
      neuerVerein.hidden = !neu;
      neuerVerein.querySelector('input').disabled = !neu;
    };
    vereinswahl.addEventListener('change', zeigen);
    zeigen();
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

// Installierte App: Lag die Übersicht länger im Hintergrund, beim Öffnen wieder mit den aktuellen Terminen beginnen.
if (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone) {
  let verborgenSeit = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { verborgenSeit = Date.now(); return; }
    const lange = verborgenSeit && Date.now() - verborgenSeit > 30 * 60 * 1000;
    if (lange && location.pathname === '/' && navigator.onLine) location.replace('/');
  });
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}
