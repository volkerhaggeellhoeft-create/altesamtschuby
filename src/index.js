// Raumverwaltung Altes Amt Schuby – Einstiegspunkt (Cloudflare Worker)
import { html, seite, weiter } from './lib/html.js';
import { sitzungLaden, einstellung } from './lib/anmeldung.js';
import { mailSenden } from './lib/mail.js';
import * as konto from './seiten/konto.js';
import * as pflege from './seiten/pflege.js';

async function startseite(request, env, sitzung) {
  return seite({ titel: 'Start', person: sitzung?.person, umgebung: env.UMGEBUNG, inhalt: html`
    <div class="karte"><h1>Raumverwaltung Altes Amt Schuby</h1>
      <p>Die öffentliche Raumübersicht mit allen Veranstaltungen entsteht im nächsten Schritt.</p>
      ${sitzung?.person.darf('pflege.gebaeude') ? html`<a class="knopf haupt" href="/pflege">Zum Pflegetool</a>` : ''}
    </div>` });
}

async function rechtstext(env, sitzung, titel, absaetze) {
  const anbieter = await einstellung(env, 'impressum_anbieter', '');
  return seite({ titel, person: sitzung?.person, umgebung: env.UMGEBUNG, inhalt: html`
    <div class="karte"><h1>${titel}</h1><p><strong>Anbieter und Verantwortlich:</strong><br>${anbieter}</p>
    ${absaetze.map((a) => html`<p>${a}</p>`)}</div>` });
}

async function bearbeite(request, env) {
  const url = new URL(request.url);
  const pfad = url.pathname.replace(/\/+$/, '') || '/';
  const m = request.method;
  const sitzung = await sitzungLaden(request, env);

  // Öffentlich
  if (pfad === '/' && m === 'GET') return startseite(request, env, sitzung);
  if (pfad === '/impressum') return rechtstext(env, sitzung, 'Impressum', ['Der vollständige Impressumstext wird vor dem Start ergänzt.']);
  if (pfad === '/datenschutz') return rechtstext(env, sitzung, 'Datenschutz', ['Die vollständige Datenschutzerklärung wird vor dem Start ergänzt. Diese Seite lädt keine Inhalte von fremden Servern und setzt nur ein technisch nötiges Anmelde-Cookie.']);
  if (pfad === '/barrierefreiheit') return rechtstext(env, sitzung, 'Erklärung zur Barrierefreiheit', ['Ziel ist die Konformität mit WCAG 2.1 AA (BITV 2.0). Die vollständige Erklärung wird vor dem Start ergänzt.']);

  // Konto
  if (pfad === '/anmelden') return m === 'POST' ? konto.anmelden(request, env) : konto.anmeldenSeite(request, env);
  if (pfad === '/abmelden') return konto.abmelden(request, env);
  if (pfad === '/passwort') return m === 'POST' ? konto.passwortSpeichern(request, env) : konto.passwortSeite(request, env);
  if (pfad === '/passwort-vergessen') return m === 'POST' ? konto.vergessenAnfordern(request, env, mailSenden) : konto.vergessenSeite(request, env);
  if (pfad === '/einrichtung') return konto.einrichtung(request, env);

  // Pflegetool – nur angemeldet
  if (pfad === '/pflege' || pfad.startsWith('/pflege/')) {
    if (!sitzung) return weiter('/anmelden');
    const teile = pfad.split('/').slice(2); // ['', 'pflege', ...]
    const [modul, id, aktion] = teile;
    if (!modul) return pflege.uebersicht(request, env, sitzung);
    if (modul === 'einstellungen') return pflege.einstellungen(request, env, sitzung);
    if (modul === 'protokoll') return pflege.protokoll(request, env, sitzung);
    if (modul === 'personen') {
      if (!id) return pflege.personenListe(request, env, sitzung);
      if (id !== 'neu' && !/^\d+$/.test(id)) return nichtGefunden(env, sitzung);
      if (aktion === 'einladung' && m === 'POST') return pflege.personEinladung(request, env, sitzung, id);
      if (aktion === 'status' && m === 'POST') return pflege.personStatus(request, env, sitzung, id);
      if (!aktion) return pflege.personBearbeiten(request, env, sitzung, id);
      return nichtGefunden(env, sitzung);
    }
    if (pflege.MODULE[modul]) {
      if (!id) return pflege.modulListe(request, env, sitzung, modul);
      if (id !== 'neu' && !/^\d+$/.test(id)) return nichtGefunden(env, sitzung);
      if (aktion === 'aktiv' && m === 'POST') return pflege.modulAktivUmschalten(request, env, sitzung, modul, id);
      if (!aktion) return pflege.modulBearbeiten(request, env, sitzung, modul, id);
    }
  }
  return nichtGefunden(env, sitzung);
}

function nichtGefunden(env, sitzung) {
  return seite({ titel: 'Nicht gefunden', person: sitzung?.person, umgebung: env.UMGEBUNG, status: 404,
    inhalt: html`<div class="karte schmal"><h1>Seite nicht gefunden</h1><p><a href="/">Zur Startseite</a></p></div>` });
}

export default {
  async fetch(request, env) {
    try {
      return await bearbeite(request, env);
    } catch (e) {
      console.error(e);
      return seite({ titel: 'Fehler', umgebung: env.UMGEBUNG, status: 500,
        inhalt: html`<div class="karte schmal"><h1>Es ist ein Fehler aufgetreten</h1><p>Bitte versuchen Sie es später erneut.</p></div>` });
    }
  },
};
