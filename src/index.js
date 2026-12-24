/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Raumverwaltung Altes Amt Schuby – Einstiegspunkt (Cloudflare Worker)
import { G, gemeindeLaden } from './lib/gemeinde.js';
import { html, seite, weiter } from './lib/html.js';
import { antragsregeln } from './lib/antragsregeln.js';
import { sitzungLaden, einstellung } from './lib/anmeldung.js';
import { mailSenden } from './lib/mail.js';
import * as konto from './seiten/konto.js';
import * as pflege from './seiten/pflege.js';
import * as registrierung from './seiten/registrierung.js';
import * as buchung from './seiten/buchung.js';
import * as freigabe from './seiten/freigabe.js';
import * as uebersicht from './seiten/uebersicht.js';
import * as veranstaltungen from './seiten/veranstaltungen.js';
import * as newsletter from './seiten/newsletter.js';
import * as serien from './seiten/serien.js';
import * as sperren from './seiten/sperren.js';
import * as verlegung from './seiten/verlegung.js';
import * as materialSeite from './seiten/material.js';
import * as statistik from './seiten/statistik.js';
import { appSeite } from './seiten/app.js';
import { appManifest, offlineSeite } from './seiten/geraet.js';
import { zeitgesteuert } from './zeitplan.js';

// Browser rufen die Seite danach ein Jahr lang nur noch verschlüsselt auf (HSTS). Feste Dateien: public/_headers.
const HSTS = 'max-age=31536000';
const LOKAL = /^(localhost|\[.*\]|\d+(\.\d+){3})$/; // Testsystem auf dem eigenen Rechner

async function rechtstext(env, sitzung, titel, absaetze) {
  const anbieter = await einstellung(env, 'impressum_anbieter', '');
  return seite({ titel, person: sitzung?.person, umgebung: env.UMGEBUNG, inhalt: html`
    <div class="karte"><h1>${titel}</h1><p><strong>Anbieter und Verantwortlich:</strong><br>${anbieter}</p>
    ${absaetze.map((a) => html`<p>${a}</p>`)}</div>` });
}

async function bearbeite(request, env, ctx) {
  const url = new URL(request.url);
  const pfad = url.pathname.replace(/\/+$/, '') || '/';
  const m = request.method;
  await gemeindeLaden(env);

  // Für die Handy-App: ohne Sitzung, mit dem eingestellten Namen
  if (pfad === '/app.webmanifest' && m === 'GET') return appManifest();
  if (pfad === '/offline' && m === 'GET') return offlineSeite();

  const sitzung = await sitzungLaden(request, env);

  // Öffentlich
  if (pfad === '/' && m === 'GET') return uebersicht.startseite(request, env, sitzung);
  const materialPfad = pfad.match(/^\/termin\/(\d+)\/material$/);
  if (materialPfad) {
    if (!sitzung) return weiter('/anmelden');
    return m === 'POST' ? materialSeite.speichern(request, env, sitzung, materialPfad[1]) : materialSeite.seiteZeigen(request, env, sitzung, materialPfad[1]);
  }
  const verlegenPfad = pfad.match(/^\/termin\/(\d+)\/verlegen$/);
  if (verlegenPfad) {
    if (!sitzung) return weiter('/anmelden');
    return m === 'POST' ? verlegung.gemeindeAbsenden(request, env, sitzung, verlegenPfad[1]) : verlegung.gemeindeSeite(request, env, sitzung, verlegenPfad[1]);
  }
  const terminPfad = pfad.match(/^\/termin\/(\d+)(\/kalender\.ics)?$/);
  if (terminPfad && m === 'GET') {
    const fehlt = () => nichtGefunden(env, sitzung);
    return terminPfad[2] ? uebersicht.terminIcs(request, env, sitzung, terminPfad[1], fehlt) : uebersicht.terminSeite(request, env, sitzung, terminPfad[1], fehlt);
  }

  // Veranstaltungsübersicht (öffentlich), Eintragen und Bearbeiten nur angemeldet
  if (pfad === '/veranstaltungen' && m === 'GET') return veranstaltungen.uebersichtSeite(request, env, sitzung);
  if (pfad === '/veranstaltungen/neu') return sitzung ? veranstaltungen.neu(request, env, sitzung) : weiter('/anmelden');
  const va = pfad.match(/^\/veranstaltung\/(\d+)(?:\/(kalender\.ics|aendern|entfernen))?$/);
  if (va) {
    const fehlt = () => nichtGefunden(env, sitzung);
    if (va[2] === 'aendern' || va[2] === 'entfernen') return sitzung ? veranstaltungen[va[2]](request, env, sitzung, va[1], fehlt) : weiter('/anmelden');
    if (m === 'GET') return va[2] ? veranstaltungen.kalenderDatei(request, env, va[1], fehlt) : veranstaltungen.detailSeite(request, env, sitzung, va[1], fehlt);
  }

  // Newsletter (öffentlich)
  if (pfad === '/newsletter') return m === 'POST' ? newsletter.newsletterAnmelden(request, env, sitzung, ctx) : newsletter.newsletterSeite(request, env, sitzung);
  if (pfad === '/newsletter/bestaetigen') return newsletter.newsletterBestaetigen(request, env, sitzung);
  if (pfad === '/newsletter/abbestellen') return newsletter.newsletterAbbestellen(request, env, sitzung, ctx);
  if (pfad === '/newsletter/abmelden') return newsletter.newsletterAbmelden(request, env, sitzung);

  // Registrierung als Bucher (öffentlich)
  if (pfad === '/registrieren') return m === 'POST' ? registrierung.registrieren(request, env, sitzung, ctx) : registrierung.registrierenSeite(request, env, sitzung);
  if (pfad === '/registrieren/bestaetigen') return registrierung.bestaetigen(request, env, sitzung);
  if (pfad === '/app' && m === 'GET') return appSeite(env, sitzung);
  if (pfad === '/impressum') return rechtstext(env, sitzung, 'Impressum', ['Der vollständige Impressumstext wird vor dem Start ergänzt.']);
  if (pfad === '/datenschutz') return rechtstext(env, sitzung, 'Datenschutz', ['Die vollständige Datenschutzerklärung wird vor dem Start ergänzt. Diese Seite lädt keine Inhalte von fremden Servern und setzt nur ein technisch nötiges Anmelde-Cookie.',
    ...((await antragsregeln(env)).okrMail ? [`Beantragt ein Verein einen Zugang, der noch nicht in der Vereinsliste steht, informieren wir ${G.dv.akkusativ} per E-Mail. Die Mail enthält den Namen des Vereins, den Veranstaltungsgrund sowie Name, Telefonnummer und E-Mail-Adresse der antragstellenden Person. Die Anschrift geben wir nicht weiter.`] : [])]);
  if (pfad === '/barrierefreiheit') return rechtstext(env, sitzung, 'Erklärung zur Barrierefreiheit', ['Ziel ist die Konformität mit WCAG 2.1 AA (BITV 2.0). Die vollständige Erklärung wird vor dem Start ergänzt.']);

  // Konto
  if (pfad === '/anmelden') return m === 'POST' ? konto.anmelden(request, env) : konto.anmeldenSeite(request, env);
  if (pfad === '/abmelden') return konto.abmelden(request, env);
  if (pfad === '/passwort') return m === 'POST' ? konto.passwortSpeichern(request, env) : konto.passwortSeite(request, env);
  if (pfad === '/passwort-vergessen') return m === 'POST' ? konto.vergessenAnfordern(request, env, mailSenden) : konto.vergessenSeite(request, env);
  if (pfad === '/einrichtung') return konto.einrichtung(request, env);

  // Rauminformationen (Plätze, Größe, Ausstattung) – nur angemeldet, für alle Rollen
  if (pfad === '/raeume') return sitzung ? registrierung.raeumeSeite(request, env, sitzung) : weiter('/anmelden');

  // Buchen, eigene Termine, Freigaben – nur angemeldet
  if (['/buchen', '/meine-termine', '/freigaben'].some((x) => pfad === x || pfad.startsWith(`${x}/`))) {
    if (!sitzung) return weiter('/anmelden');
    if (pfad === '/buchen') return m === 'POST' ? buchung.buchen(request, env, sitzung) : buchung.buchenSeite(request, env, sitzung);
    if (pfad === '/meine-termine') return buchung.meineTermine(request, env, sitzung);
    if (pfad === '/freigaben') return freigabe.freigabenSeite(request, env, sitzung);
    const vw = pfad.match(/^\/meine-termine\/(\d+)\/verlegen(\/zurueckziehen)?$/);
    if (vw && vw[2] && m === 'POST') return verlegung.wunschZurueckziehen(request, env, sitzung, vw[1]);
    if (vw && !vw[2]) return m === 'POST' ? verlegung.wunschAbsenden(request, env, sitzung, vw[1]) : verlegung.wunschSeite(request, env, sitzung, vw[1]);
    const vf = pfad.match(/^\/freigaben\/verlegung\/(\d+)$/);
    if (vf && m === 'POST') return verlegung.wunschEntscheiden(request, env, sitzung, vf[1]);
    const a = pfad.match(/^\/meine-termine\/(\d+)\/absagen$/);
    if (a && m === 'POST') return buchung.absagen(request, env, sitzung, a[1]);
    const t = pfad.match(/^\/freigaben\/termin\/(\d+)$/);
    if (t && m === 'POST') return freigabe.terminEntscheiden(request, env, sitzung, t[1]);
    const r = pfad.match(/^\/freigaben\/registrierung\/(\d+)$/);
    if (r && m === 'POST') return freigabe.registrierungEntscheiden(request, env, sitzung, r[1]);
    return nichtGefunden(env, sitzung);
  }

  // Serientermine – Gebäudemanager und Bürgermeisterin
  if (pfad === '/serien' || pfad.startsWith('/serien/')) {
    if (!sitzung) return weiter('/anmelden');
    if (pfad === '/serien') return serien.liste(request, env, sitzung);
    if (pfad === '/serien/neu') return m === 'POST' ? serien.neuAbsenden(request, env, sitzung) : serien.neuSeite(request, env, sitzung);
    const sm = pfad.match(/^\/serien\/(\d+)(?:\/(aendern|absagen)|\/termin\/(\d+)\/absagen)?$/);
    if (sm && m === 'GET' && !sm[2] && !sm[3]) return serien.ansicht(request, env, sitzung, sm[1]);
    if (sm && m === 'POST' && sm[2] === 'aendern') return serien.aendern(request, env, sitzung, sm[1]);
    if (sm && m === 'POST' && sm[2] === 'absagen') return serien.serieAbsagen(request, env, sitzung, sm[1]);
    if (sm && m === 'POST' && sm[3]) return serien.tagAbsagen(request, env, sitzung, sm[1], sm[3]);
    return nichtGefunden(env, sitzung);
  }

  // Statistik – nur intern
  if (pfad === '/statistik' || pfad === '/statistik.csv') {
    if (!sitzung) return weiter('/anmelden');
    return pfad === '/statistik' ? statistik.seiteZeigen(request, env, sitzung) : statistik.csvHerunterladen(request, env, sitzung);
  }

  // Raumsperren – Gebäudemanager und Bürgermeisterin
  if (pfad === '/sperren' || pfad.startsWith('/sperren/')) {
    if (!sitzung) return weiter('/anmelden');
    if (pfad === '/sperren') return sperren.liste(request, env, sitzung);
    if (pfad === '/sperren/neu') return m === 'POST' ? sperren.neuAbsenden(request, env, sitzung) : sperren.neuSeite(request, env, sitzung);
    const sp = pfad.match(/^\/sperren\/(\d+)(\/aufheben)?$/);
    if (sp && m === 'GET' && !sp[2]) return sperren.ansicht(request, env, sitzung, sp[1]);
    if (sp && m === 'POST' && sp[2]) return sperren.aufheben(request, env, sitzung, sp[1]);
    return nichtGefunden(env, sitzung);
  }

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

async function antworten(request, env, ctx) {
  try {
    return await bearbeite(request, env, ctx);
  } catch (e) {
    console.error(e);
    return seite({ titel: 'Fehler', umgebung: env.UMGEBUNG, status: 500,
      inhalt: html`<div class="karte schmal"><h1>Es ist ein Fehler aufgetreten</h1><p>Bitte versuchen Sie es später erneut.</p></div>` });
  }
}

export default {
  async fetch(request, env, ctx) {
    // Ohne eingetragene BASIS_URL gilt die Adresse, unter der die Seite gerade aufgerufen wird.
    const url = new URL(request.url);
    if (url.protocol === 'http:' && !LOKAL.test(url.hostname)) {
      url.protocol = 'https:';
      return new Response(null, { status: 308, headers: { Location: url.href } });
    }
    env = { ...env, BASIS_URL: (env.BASIS_URL || url.origin).replace(/\/+$/, '') };
    const antwort = await antworten(request, env, ctx);
    antwort.headers.set('Strict-Transport-Security', HSTS);
    return antwort;
  },
  async scheduled(event, env, ctx) {
    env = { ...env, BASIS_URL: (env.BASIS_URL || '').replace(/\/+$/, '') };
    ctx.waitUntil(zeitgesteuert(event, env));
  },
};
