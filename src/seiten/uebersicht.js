/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Öffentliche Raumübersicht (ohne Anmeldung): Tag, Woche, Liste. Dazu Termindetails und Kalenderdatei (.ics).
import { G } from '../lib/gemeinde.js';
import { html, seite, hinweis } from '../lib/html.js';
import { sperrEintraege } from '../lib/sperren.js';
import { terminMaterial, materialText } from '../lib/material.js';
import { newsletterKasten } from './newsletter.js';
import { appKasten } from './app.js';
import { jetzt, istDatum, plusTage, wochenbeginn, datumLang, datumKurz, wochentagKurz, monatKurz, minuten } from '../lib/zeit.js';
import { icsFuerTermin } from '../lib/kalender.js';
import { termineZeitraum, terminLaden, sichtbar, STATUS_TEXT } from '../lib/termine.js';

// Tagesraster: 07:00 bis 23:00 Uhr in Viertelstunden (64 Spalten, Klassen gs-/gw- in app.css)
const RASTER_VON = 7 * 60;
const RASTER_BIS = 23 * 60;
const SLOTS = (RASTER_BIS - RASTER_VON) / 15;
const ANSICHTEN = { tag: 'Tag', woche: 'Woche', liste: 'Liste' };

function link(params, aenderung) {
  const p = { ...params, ...aenderung };
  const q = new URLSearchParams();
  if (p.ansicht && p.ansicht !== 'tag') q.set('ansicht', p.ansicht);
  // Am Handy steht auch „heute“ in der Adresse, sonst würde die Startseite auf den nächsten Tag mit Terminen springen
  if (p.datum && (p.mobil || p.datum !== jetzt().datum)) q.set('datum', p.datum);
  if (p.gebaeude && p.gebaeude !== p.standardGebaeude) q.set('gebaeude', p.gebaeude);
  if (p.raum) q.set('raum', p.raum);
  const s = q.toString();
  return s ? `/?${s}` : '/';
}

const serienSymbol = (t) => (t.serie_id ? html` <span class="serie-symbol" aria-hidden="true" title="Serientermin">↻</span><span class="nur-vorlesen"> (Serientermin)</span>` : '');
const statusVorlesen = (t) => html`${serienSymbol(t)}${t.verdeckt ? '' : t.blass ? html`<span class="nur-vorlesen"> (geplant, noch nicht freigegeben)</span>` : ''}`;
const klasse = (t) => (t.gesperrt ? 'gesperrt' : t.verdeckt ? 'verdeckt' : t.blass ? 'geplant' : 'belegt');
const zeitText = (t) => (t.ganztags ? 'ganztägig' : `${t.beginn}–${t.ende}`);
// Termine verlinken auf ihre Seite; Sperren nur für die Gemeinde (Bürger sehen nur „Gesperrt“)
const ziel = (t) => (t.gesperrt ? t.link : `/termin/${t.id}`);
const verweis = (t, klassen, inhalt) => (ziel(t)
  ? html`<a class="${klassen}" href="${ziel(t)}">${inhalt}</a>` : html`<span class="${klassen}">${inhalt}</span>`);

function blockTag(t) {
  const von = Math.max(minuten(t.beginn), RASTER_VON);
  const bis = Math.min(minuten(t.ende), RASTER_BIS);
  if (bis <= von) return '';
  const start = Math.floor((von - RASTER_VON) / 15) + 1;
  const breite = Math.max(1, Math.ceil((bis - RASTER_VON) / 15) + 1 - start);
  return verweis(t, `block ${klasse(t)} gs-${start} gw-${breite}`, html`
    <span class="block-zeit">${zeitText(t)}</span> <strong>${t.anzeige}</strong>${statusVorlesen(t)}
    ${t.verein_anzeige ? html`<span class="block-verein">${t.verein_anzeige}</span>` : ''}`);
}

function tagAnsicht(raeume, termine, datum) {
  if (!raeume.length) return html`<p class="karte">In diesem Gebäude sind noch keine Räume erfasst.</p>`;
  const stunden = [];
  for (let h = RASTER_VON / 60; h < RASTER_BIS / 60; h++) stunden.push(h);
  return html`
  <section class="karte tagesplan" aria-label="Belegung am ${datumLang(datum)}">
    <div class="tagesplan-innen">
      <div class="plan-zeile kopfzeile" aria-hidden="true"><span class="plan-raum"></span>
        <div class="plan-spur">${stunden.map((h, i) => html`<span class="stunde gs-${i * 4 + 1} gw-4">${h}</span>`)}</div></div>
      ${raeume.map((r) => {
        const eigene = termine.filter((t) => t.raum_id === r.id);
        return html`<div class="plan-zeile ${eigene.length ? '' : 'leer'}">
          <h3 class="plan-raum">${r.bezeichnung}${r.barrierefrei ? html`<span class="leise klein-text">barrierefrei</span>` : ''}</h3>
          <div class="plan-spur">${eigene.length ? eigene.map(blockTag) : html`<span class="frei gs-1 gw-${SLOTS}">Ganztägig frei</span>`}</div>
        </div>`;
      })}
    </div>
  </section>`;
}

function datumsleiste(montag, gewaehlt, heute, belegteTage, params) {
  return html`<nav class="datumsleiste" aria-label="Tag wählen">${[0, 1, 2, 3, 4, 5, 6].map((i) => plusTage(montag, i)).map((d) => html`
    <a href="${link(params, { datum: d })}" class="${d === heute ? 'heute' : ''}" ${d === gewaehlt ? html`aria-current="date"` : ''}>
      <span aria-hidden="true">${wochentagKurz(d)}</span><strong aria-hidden="true">${Number(d.slice(8, 10))}</strong>
      <span class="tag-punkt ${belegteTage.has(d) ? 'voll' : ''}" aria-hidden="true"></span>
      <span class="nur-vorlesen">${datumLang(d)}${belegteTage.has(d) ? ', mit Terminen' : ''}</span></a>`)}</nav>`;
}

function eintrag(t, mitDatum = false) {
  return html`<li class="eintrag ${klasse(t)}">${verweis(t, 'eintrag-innen', html`
    <span class="eintrag-zeit">${mitDatum ? `${datumKurz(t.datum)}, ` : ''}${zeitText(t)}${t.ganztags ? '' : ' Uhr'}</span>
    <strong>${t.anzeige}</strong>${statusVorlesen(t)}
    <span class="leise">${t.raum_name}${t.verein_anzeige ? ` · ${t.verein_anzeige}` : ''}${t.blass ? ' · geplant' : ''}</span>`)}</li>`;
}

function wochenAnsicht(termine, montag, params) {
  const tage = [0, 1, 2, 3, 4, 5, 6].map((i) => plusTage(montag, i));
  const heute = jetzt().datum;
  return html`<section class="woche" aria-label="Woche ab ${datumLang(montag)}">${tage.map((d) => {
    const liste = termine.filter((t) => t.datum === d);
    return html`<div class="woche-tag ${d === heute ? 'heute' : ''}">
      <h3><a href="${link(params, { ansicht: 'tag', datum: d })}">${wochentagKurz(d)} ${datumKurz(d).slice(0, 6)}</a>${d === heute ? html` <span class="marke-status">heute</span>` : ''}</h3>
      ${liste.length ? html`<ul class="eintraege">${liste.map((t) => eintrag(t))}</ul>` : html`<p class="leise">frei</p>`}</div>`;
  })}</section>`;
}

function listenAnsicht(termine) {
  if (!termine.length) return html`<p class="karte">In diesem Zeitraum stehen keine Veranstaltungen an.</p>`;
  const tage = [...new Set(termine.map((t) => t.datum))];
  return html`<section class="karte liste" aria-label="Veranstaltungen als Liste">${tage.map((d) => html`
    <h3>${datumLang(d)}</h3><ul class="eintraege">${termine.filter((t) => t.datum === d).map((t) => eintrag(t))}</ul>`)}</section>`;
}

function legende() {
  return html`<ul class="legende" aria-label="Legende">
    <li><span class="farbe belegt" aria-hidden="true"></span>Freigegebene Veranstaltung</li>
    <li><span class="farbe geplant" aria-hidden="true"></span>Geplant, noch nicht freigegeben</li>
    <li><span class="farbe verdeckt" aria-hidden="true"></span>Gebucht (nicht öffentlich)</li>
    <li><span class="farbe gesperrt" aria-hidden="true"></span>Raum gesperrt</li></ul>`;
}

export async function startseite(request, env, sitzung) {
  const person = sitzung?.person || null;
  const url = new URL(request.url);
  const heute = jetzt();
  const ansicht = ANSICHTEN[url.searchParams.get('ansicht')] ? url.searchParams.get('ansicht') : 'tag';
  const mobil = /Mobi/.test(request.headers.get('User-Agent') || '');
  const datumGewaehlt = istDatum(url.searchParams.get('datum'));
  let datum = datumGewaehlt ? url.searchParams.get('datum') : heute.datum;
  const gebaeudeListe = (await env.DB.prepare('SELECT * FROM gebaeude WHERE aktiv = 1 ORDER BY id').all()).results;
  const standardGebaeude = String(gebaeudeListe[0]?.id || '');
  const gewaehlt = gebaeudeListe.find((g) => String(g.id) === url.searchParams.get('gebaeude')) || gebaeudeListe[0];
  const params = { ansicht, datum, gebaeude: String(gewaehlt?.id || ''), standardGebaeude, mobil };
  const gid = gewaehlt?.id || 0;

  const raeume = (await env.DB.prepare('SELECT * FROM raum WHERE aktiv = 1 AND gebaeude_id = ? ORDER BY bezeichnung').bind(gid).all()).results;
  // Einzelner Raum: gilt für Tag, Woche, Liste und Datumsleiste. Ein Raum aus einem anderen Gebäude zählt als „Alle Räume“.
  const raum = raeume.find((r) => String(r.id) === url.searchParams.get('raum'));
  params.raum = raum ? String(raum.id) : '';
  const imRaum = (t) => !raum || t.raum_id === raum.id;

  // Alle kommenden Veranstaltungen ab jetzt, ohne die nur als „Gebucht“ gezeigten
  const kommende = (await termineZeitraum(env, person, { von: heute.datum, bis: plusTage(heute.datum, 120), gebaeudeId: gid }))
    .filter((t) => !t.verdeckt && (t.datum > heute.datum || t.ende > heute.uhrzeit));
  // Start am Handy: Steht heute nichts mehr an, gleich den nächsten Tag mit Veranstaltungen zeigen
  const naechsterTag = kommende.find(imRaum)?.datum;
  const gesprungen = mobil && !datumGewaehlt && ansicht === 'tag' && !!naechsterTag && naechsterTag > heute.datum;
  if (gesprungen) datum = params.datum = naechsterTag;

  let von = datum, bis = datum, schritt = 1, ueberschrift = datumLang(datum);
  if (ansicht === 'woche') { von = wochenbeginn(datum); bis = plusTage(von, 6); schritt = 7; ueberschrift = `${datumKurz(von)} bis ${datumKurz(bis)}`; }
  if (ansicht === 'liste') { bis = plusTage(datum, 59); schritt = 60; ueberschrift = `ab ${datumLang(datum)}`; }
  const termine = [...await termineZeitraum(env, person, { von, bis, gebaeudeId: gid }), ...await sperrEintraege(env, person, { von, bis, gebaeudeId: gid })]
    .filter(imRaum).sort((a, b) => (a.datum + a.beginn).localeCompare(b.datum + b.beginn));

  // Datumsleiste am Handy: die Woche des gewählten Tages, Punkt = an diesem Tag findet etwas statt
  const montag = wochenbeginn(datum);
  const belegteTage = new Set((ansicht === 'tag' ? await termineZeitraum(env, person, { von: montag, bis: plusTage(montag, 6), gebaeudeId: gid }) : []).filter(imRaum).map((t) => t.datum));

  // "Als Nächstes": die nächsten drei Veranstaltungen. Am Handy steht der Tagesplan darüber, deshalb dort nur, was danach kommt.
  const naechste = kommende.filter((t) => !mobil || t.datum > bis).slice(0, 3);

  const inhalt = html`<div class="start">
  <section class="buehne" aria-labelledby="h-buehne">
    <div class="buehne-text">
      ${G.untertitel ? html`<span class="etikett"><span class="punkt-gruen" aria-hidden="true"></span>${G.untertitel}</span>` : ''}
      <h1 id="h-buehne">Was ist los ${G.im}?</h1>
      <p>Alle Veranstaltungen und freien Räume auf einen Blick. Vereine ${G.aus} buchen nach Anmeldung direkt online.</p>
      <div class="zeile">
        ${person?.darf('termin.anfragen') ? html`<a class="knopf haupt gross" href="/buchen">Raum anfragen</a>`
          : person ? '' : html`<a class="knopf haupt gross" href="/registrieren">Raumbuchung beantragen</a>`}
        ${person ? html`<a class="knopf gross" href="/raeume">Räume ansehen</a>` : ''}
      </div>
    </div>
    <aside class="naechstes ${naechste.length ? '' : 'ohne'}" data-ansicht="naechstes" aria-labelledby="h-naechstes">
      <h2 id="h-naechstes">Als Nächstes</h2>
      ${naechste.length ? naechste.map((t, i) => html`
        <a class="naechstes-eintrag ${t.blass ? 'geplant' : ''}" href="/termin/${t.id}">
          <span class="kalenderblatt ${i === 0 ? 'erstes' : ''}" aria-hidden="true"><strong>${Number(t.datum.slice(8, 10))}</strong><span>${monatKurz(t.datum)}</span></span>
          <span><strong>${t.anzeige}</strong>${statusVorlesen(t)}<span class="leise klein-text">${datumKurz(t.datum)}, ${t.beginn} Uhr · ${t.raum_name}</span></span>
        </a>`) : html`<p class="leise">Zurzeit sind keine Veranstaltungen eingetragen.</p>`}
    </aside>
  </section>

  <div class="steuerung">
    ${gebaeudeListe.length > 1 || raeume.length > 1 ? html`<form method="get" action="/" class="auswahl" data-auswahl>
      <input type="hidden" name="ansicht" value="${ansicht}"><input type="hidden" name="datum" value="${datum}">
      ${gebaeudeListe.length > 1 ? html`<div class="wahlfeld"><label for="gebaeude">Gebäude</label>
        <select id="gebaeude" name="gebaeude" autocomplete="off">${gebaeudeListe.map((g) => html`<option value="${g.id}" ${g.id === gid ? html`selected` : ''}>${g.bezeichnung}</option>`)}</select></div>` : ''}
      <div class="wahlfeld" data-ansicht="raum">${raeume.length > 1 ? html`<label for="raum">Raum</label>
        <select id="raum" name="raum" autocomplete="off"><option value="">Alle Räume</option>${raeume.map((r) => html`<option value="${r.id}" ${r.id === raum?.id ? html`selected` : ''}>${r.bezeichnung}</option>`)}</select>` : ''}</div>
      <button class="knopf nur-ohne-js" type="submit">Anzeigen</button>
      <span class="nur-vorlesen" role="status"></span></form>` : ''}
    <div class="zeile datumswahl" data-ansicht="datum">
      <a class="rund" href="${link(params, { datum: plusTage(datum, -schritt) })}" aria-label="Zurück">‹</a>
      <h2 class="zeitraum" aria-live="polite">${ueberschrift}</h2>
      <a class="rund" href="${link(params, { datum: plusTage(datum, schritt) })}" aria-label="Weiter">›</a>
      <a class="knopf klein" href="${link(params, { datum: heute.datum })}">Heute</a>
    </div>
    <nav class="umschalter" aria-label="Ansicht wählen" data-ansicht="umschalter">${Object.entries(ANSICHTEN).map(([k, t]) => html`
      <a href="${link(params, { ansicht: k })}" ${k === ansicht ? html`aria-current="page"` : ''}>${t}</a>`)}</nav>
  </div>
  <div class="plan" data-ansicht="plan">
  ${gesprungen ? html`<p class="sprung-hinweis">Heute steht nichts mehr an. Hier ist der nächste Tag mit Terminen.</p>` : ''}
  ${ansicht === 'tag' ? datumsleiste(montag, datum, heute.datum, belegteTage, params) : ''}
  ${ansicht === 'tag' ? tagAnsicht(raum ? [raum] : raeume, termine, datum) : ansicht === 'woche' ? wochenAnsicht(termine, von, params) : listenAnsicht(termine)}
  </div>
  ${legende()}
  ${newsletterKasten()}
  ${appKasten()}
  </div>`;
  return seite({ titel: 'Raumbelegung', person, aktiv: 'start', umgebung: env.UMGEBUNG, inhalt });
}

// ---------- Termindetails ----------

async function sichtbarerTermin(env, sitzung, idText) {
  if (!/^\d+$/.test(idText || '')) return null;
  const t = await terminLaden(env, Number(idText));
  return t ? sichtbar(t, sitzung?.person) : null;
}

export async function terminSeite(request, env, sitzung, idText, nichtGefunden) {
  const t = await sichtbarerTermin(env, sitzung, idText);
  if (!t) return nichtGefunden();
  const p = sitzung?.person;
  const intern = p && (p.darf('termin.alle_lesen') || t.bucher_id === p.id);
  const bucher = intern ? await env.DB.prepare('SELECT vorname, nachname FROM person WHERE id = ?').bind(t.bucher_id).first() : null;
  const g = await env.DB.prepare('SELECT * FROM gebaeude WHERE id = ?').bind(t.gebaeude_id).first();
  const material = intern ? materialText(await terminMaterial(env, t.id)) : '';
  const materialAendern = p?.darf('termin.freigeben') && t.datum >= jetzt().datum;
  return seite({ titel: t.anzeige, person: p, umgebung: env.UMGEBUNG, inhalt: html`
    <div class="karte schmal-breit">
      <p><a href="/?datum=${t.datum}&amp;gebaeude=${t.gebaeude_id}">‹ Zurück zur Übersicht</a></p>
      <h1>${t.anzeige}</h1>
      ${hinweis('ok', new URL(request.url).searchParams.get('ok'))}
      ${t.blass ? html`<p class="hinweis info">Dieser Termin ist geplant und noch nicht freigegeben.</p>` : ''}
      <dl class="angaben">
        <dt>Datum</dt><dd>${datumLang(t.datum)}</dd>
        <dt>Uhrzeit</dt><dd>${t.beginn} bis ${t.ende} Uhr</dd>
        <dt>Ort</dt><dd>${t.raum_name}, ${g.bezeichnung}${g.strasse ? `, ${g.strasse}, ${g.plz} ${g.ort}` : ''}</dd>
        ${t.verein_anzeige ? html`<dt>Verein</dt><dd>${t.verein_anzeige}</dd>` : ''}
        ${!t.verdeckt && t.beschreibung ? html`<dt>Beschreibung</dt><dd>${t.beschreibung}</dd>` : ''}
        ${intern ? html`<dt>Status</dt><dd>${STATUS_TEXT[t.status]}${t.oeffentlich ? '' : ' · nicht öffentlich'}</dd>
          <dt>Angefragt von</dt><dd>${bucher.vorname} ${bucher.nachname}</dd>
          <dt>Kontakt</dt><dd>${t.kontakt_name} · ${t.kontakt_telefon} · ${t.kontakt_email}</dd>
          ${material || materialAendern ? html`<dt>Zusatzmaterial</dt><dd>${material || '–'}${materialAendern ? html` · <a href="/termin/${t.id}/material">ändern</a>` : ''}</dd>` : ''}` : ''}
      </dl>
      <div class="zeile">
        ${t.status === 'belegt' ? html`<a class="knopf" href="/termin/${t.id}/kalender.ics">In meinen Kalender übernehmen (.ics)</a>` : ''}
        ${t.status === 'belegt' && p?.darf('termin.verlegen') && t.datum >= jetzt().datum ? html`<a class="knopf" href="/termin/${t.id}/verlegen">Termin verlegen</a>` : ''}
      </div>
    </div>` });
}

export async function terminIcs(request, env, sitzung, idText, nichtGefunden) {
  const t = await sichtbarerTermin(env, sitzung, idText);
  if (!t || t.status !== 'belegt') return nichtGefunden();
  const g = await env.DB.prepare('SELECT * FROM gebaeude WHERE id = ?').bind(t.gebaeude_id).first();
  const ics = icsFuerTermin({ t, g, titel: t.anzeige, host: new URL(request.url).hostname,
    beschreibung: [t.verein_anzeige, t.verdeckt ? '' : t.beschreibung].filter(Boolean).join('\n'),
    url: new URL(`/termin/${t.id}`, request.url).href });
  return new Response(ics, { headers: {
    'Content-Type': 'text/calendar; charset=utf-8',
    'Content-Disposition': `attachment; filename="termin-${t.id}.ics"`,
    'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store',
  } });
}
