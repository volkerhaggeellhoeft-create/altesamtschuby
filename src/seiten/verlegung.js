/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Termine verlegen: Die Gemeinde (Recht termin.verlegen) verlegt direkt.
// Bucher stellen für ihre freigegebenen Termine einen Verlegungswunsch; bis zur Freigabe bleibt der alte Termin gültig.
import { html, seite, hinweis, weiter, verboten, ungueltigesFormular } from '../lib/html.js';
import { protokollieren, csrfPruefen } from '../lib/anmeldung.js';
import { jetzt, istDatum, istUhrzeit, datumLang, datumKurz } from '../lib/zeit.js';
import { konflikte, terminLaden } from '../lib/termine.js';
import { sperrenFuer } from '../lib/sperren.js';
import { mailSenden, anRollen } from '../lib/mail.js';
import { terminMaterialPruefen } from '../lib/material.js';

async function raeumeLaden(env) {
  return (await env.DB.prepare(`SELECT r.id, r.bezeichnung, r.gebaeude_id, r.nutzung_von, r.nutzung_bis, g.bezeichnung AS gebaeude_name
    FROM raum r JOIN gebaeude g ON g.id = r.gebaeude_id WHERE r.aktiv = 1 AND g.aktiv = 1 ORDER BY g.bezeichnung, r.bezeichnung`).all()).results;
}

const lesen = (f) => ({ raum_id: String(f.get('raum_id') || ''), datum: String(f.get('datum') || ''), beginn: String(f.get('beginn') || ''),
  ende: String(f.get('ende') || ''), nachricht: String(f.get('nachricht') || '').trim().slice(0, 1000) });

// Prüft das Ziel einer Verlegung. Andere freigegebene Termine und Sperren verhindern sie; nichts wird verdrängt.
async function zielPruefen(env, t, w, raeume) {
  const ff = {};
  const heute = jetzt();
  const raum = raeume.find((r) => String(r.id) === w.raum_id);
  if (!raum) ff.raum_id = 'Bitte wählen Sie einen Raum.';
  if (!istDatum(w.datum)) ff.datum = 'Bitte geben Sie ein gültiges Datum an.';
  else if (w.datum < heute.datum) ff.datum = 'Das Datum liegt in der Vergangenheit.';
  if (!istUhrzeit(w.beginn)) ff.beginn = 'Bitte geben Sie den Beginn an.';
  if (!istUhrzeit(w.ende)) ff.ende = 'Bitte geben Sie das Ende an.';
  if (!ff.beginn && !ff.ende && w.beginn >= w.ende) ff.ende = 'Das Ende muss nach dem Beginn liegen.';
  if (!ff.beginn && !ff.datum && w.datum === heute.datum && w.beginn <= heute.uhrzeit) ff.beginn = 'Der Beginn liegt in der Vergangenheit.';
  if (raum && !ff.beginn && !ff.ende && (w.beginn < raum.nutzung_von || w.ende > raum.nutzung_bis))
    ff.beginn = `Der Raum ist nur von ${raum.nutzung_von} bis ${raum.nutzung_bis} Uhr nutzbar.`;
  if (!Object.keys(ff).length && raum.id === t.raum_id && w.datum === t.datum && w.beginn === t.beginn && w.ende === t.ende)
    ff.datum = 'Das ist die bisherige Zeit. Bitte wählen Sie eine neue Zeit oder einen anderen Raum.';
  let andere = [];
  if (!Object.keys(ff).length) {
    andere = await konflikte(env, { raum_id: raum.id, datum: w.datum, beginn: w.beginn, ende: w.ende, id: t.id });
    const belegt = andere.filter((k) => k.status === 'belegt');
    if (belegt.length) ff.beginn = `Der Raum ist zu dieser Zeit schon vergeben (${belegt.map((k) => `${k.beginn}–${k.ende} Uhr`).join(', ')}). Bitte wählen Sie eine andere Zeit.`;
    else if ((await sperrenFuer(env, { raum_id: raum.id, datum: w.datum, beginn: w.beginn, ende: w.ende })).length) ff.beginn = 'Der Raum ist in dieser Zeit gesperrt. Bitte wählen Sie eine andere Zeit.';
  }
  // Zusatzmaterial geht mit; reicht es zur neuen Zeit nicht, gibt es nur einen Hinweis.
  const material = Object.keys(ff).length ? '' : await terminMaterialPruefen(env, t.id, { gebaeude_id: raum.gebaeude_id, datum: w.datum, beginn: w.beginn, ende: w.ende });
  return { ff, raum, anfragen: andere.filter((k) => k.status === 'geplant'), material };
}

// Führt die Verlegung aus und benachrichtigt Bucher und bereits angefragte Caterer.
async function ausfuehren(env, p, t, ziel, { wunsch = false } = {}) {
  try {
    await env.DB.prepare(`UPDATE termin SET raum_id = ?, datum = ?, beginn = ?, ende = ?, ics_sequenz = ics_sequenz + 1,
        erinnert_am = CASE WHEN serie_id IS NULL THEN NULL ELSE erinnert_am END, geaendert_am = datetime('now')
      WHERE id = ? AND status = 'belegt'`).bind(ziel.raum_id, ziel.datum, ziel.beginn, ziel.ende, t.id).run();
  } catch (e) {
    const m = String(e?.message || e);
    if (/UEBERSCHNEIDUNG/.test(m)) return 'Der Raum ist zu dieser Zeit inzwischen vergeben.';
    if (/GESPERRT/.test(m)) return 'Der Raum ist in dieser Zeit gesperrt.';
    throw e;
  }
  const alt = { datum: t.datum, beginn: t.beginn, ende: t.ende, raum_name: t.raum_name };
  await protokollieren(env, p.id, 'termin', t.id, wunsch ? 'verlegt (Wunsch freigegeben)' : 'verlegt', alt, ziel);
  // Ein anderer offener Wunsch zu diesem Termin ist damit erledigt
  if (!wunsch) await env.DB.prepare(`UPDATE verlegung SET status = 'zurueckgezogen', entschieden_von = ?, entschieden_am = datetime('now') WHERE termin_id = ? AND status = 'offen'`).bind(p.id, t.id).run();
  if (t.bucher_id !== p.id) {
    const b = await env.DB.prepare('SELECT * FROM person WHERE id = ?').bind(t.bucher_id).first();
    await mailSenden(env, { an: b.email, art: 'termin_verlegt', person: b, termin: { id: t.id }, alt, wunsch });
  }
  const caterer = (await env.DB.prepare(
    'SELECT k.* FROM termin_catering tc JOIN kontakt k ON k.id = tc.kontakt_id WHERE tc.termin_id = ? AND tc.gesendet_am IS NOT NULL'
  ).bind(t.id).all()).results;
  for (const k of caterer) if (k.email) await mailSenden(env, { an: k.email, art: 'catering_verlegt', kontakt: k, termin: { id: t.id }, alt });
  return '';
}

const fehlerAttr = (ff, k) => (ff[k] ? html`aria-invalid="true" aria-describedby="${k}-fehler"` : '');
const fehlerText = (ff, k) => (ff[k] ? html`<span class="fehlertext" id="${k}-fehler">${ff[k]}</span>` : '');

function formular(sitzung, t, raeume, w, { aktion, zurueck, wunsch, fehler = '', ff = {} }) {
  const gebaeude = [...new Set(raeume.map((r) => r.gebaeude_name))];
  const sel = (a, b) => (String(a) === String(b) ? html`selected` : '');
  return html`
  <div class="karte schmal-breit">
    <p><a href="${zurueck}">‹ Zurück</a></p>
    <h1>${wunsch ? 'Verlegung wünschen' : 'Termin verlegen'}</h1>
    <p><strong>${t.titel}</strong><br>Bisher: ${datumLang(t.datum)}, ${t.beginn} bis ${t.ende} Uhr, ${t.raum_name}</p>
    <p class="leise">${wunsch
      ? 'Die Gemeinde prüft Ihren Wunsch. Bis zur Freigabe bleibt Ihr bisheriger Termin gültig.'
      : 'Die buchende Person bekommt eine Mail mit der neuen Zeit und einer Kalenderdatei, die ihren Kalendereintrag aktualisiert. Bereits angefragte Caterer werden ebenfalls informiert.'}</p>
    ${hinweis('fehler', fehler)}
    <form method="post" action="${aktion}" novalidate>
      <input type="hidden" name="csrf" value="${sitzung.csrf}">
      <div class="feld"><label for="raum_id">Raum</label>
        <select id="raum_id" name="raum_id" ${fehlerAttr(ff, 'raum_id')}>${gebaeude.map((g) => html`<optgroup label="${g}">${raeume.filter((r) => r.gebaeude_name === g).map((r) => html`
          <option value="${r.id}" ${sel(w.raum_id, r.id)}>${r.bezeichnung} (nutzbar ${r.nutzung_von} bis ${r.nutzung_bis} Uhr)</option>`)}</optgroup>`)}</select>${fehlerText(ff, 'raum_id')}</div>
      <div class="raster drei">
        <div class="feld"><label for="datum">Neues Datum</label><input id="datum" name="datum" type="date" required min="${jetzt().datum}" value="${w.datum}" ${fehlerAttr(ff, 'datum')}>${fehlerText(ff, 'datum')}</div>
        <div class="feld"><label for="beginn">Beginn</label><input id="beginn" name="beginn" type="time" step="900" required value="${w.beginn}" ${fehlerAttr(ff, 'beginn')}>${fehlerText(ff, 'beginn')}</div>
        <div class="feld"><label for="ende">Ende</label><input id="ende" name="ende" type="time" step="900" required value="${w.ende}" ${fehlerAttr(ff, 'ende')}>${fehlerText(ff, 'ende')}</div>
      </div>
      ${wunsch ? html`<div class="feld"><label for="nachricht">Nachricht an die Gemeinde <span class="leise">(freiwillig)</span></label>
        <textarea id="nachricht" name="nachricht" class="kurz" maxlength="1000">${w.nachricht || ''}</textarea></div>` : ''}
      <button class="knopf haupt" type="submit">${wunsch ? 'Wunsch absenden' : 'Termin verlegen'}</button>
    </form>
  </div>`;
}

const startwerte = (t) => ({ raum_id: String(t.raum_id), datum: t.datum, beginn: t.beginn, ende: t.ende, nachricht: '' });
const zeige = (env, sitzung, titel, inhalt, aktiv, status = 200) => seite({ titel, person: sitzung.person, aktiv, umgebung: env.UMGEBUNG, status, inhalt });

// ---------- Gemeinde verlegt direkt ----------

async function verlegbar(env, idText) {
  const t = await terminLaden(env, Number(idText));
  return t && t.status === 'belegt' && t.datum >= jetzt().datum ? t : null;
}

export async function gemeindeSeite(request, env, sitzung, idText) {
  if (!sitzung.person.darf('termin.verlegen')) return verboten(env, sitzung);
  const t = await verlegbar(env, idText);
  if (!t) return weiter(`/termin/${idText}`);
  return zeige(env, sitzung, 'Termin verlegen', formular(sitzung, t, await raeumeLaden(env), startwerte(t),
    { aktion: `/termin/${t.id}/verlegen`, zurueck: `/termin/${t.id}` }), 'freigaben');
}

export async function gemeindeAbsenden(request, env, sitzung, idText) {
  if (!sitzung.person.darf('termin.verlegen')) return verboten(env, sitzung);
  const f = await request.formData();
  if (!csrfPruefen(f, sitzung)) return ungueltigesFormular(env, sitzung);
  const t = await verlegbar(env, idText);
  if (!t) return weiter(`/termin/${idText}`);
  const raeume = await raeumeLaden(env);
  const w = lesen(f);
  const { ff, raum, anfragen, material } = await zielPruefen(env, t, w, raeume);
  const opt = { aktion: `/termin/${t.id}/verlegen`, zurueck: `/termin/${t.id}` };
  if (Object.keys(ff).length) return zeige(env, sitzung, 'Termin verlegen', formular(sitzung, t, raeume, w, { ...opt, fehler: 'Bitte prüfen Sie Ihre Angaben.', ff }), 'freigaben', 400);
  const fehler = await ausfuehren(env, sitzung.person, t, { raum_id: raum.id, datum: w.datum, beginn: w.beginn, ende: w.ende });
  if (fehler) return zeige(env, sitzung, 'Termin verlegen', formular(sitzung, t, raeume, w, { ...opt, fehler }), 'freigaben', 409);
  const zusatz = (material ? ` Hinweis zum Zusatzmaterial: ${material} Bitte passen Sie das Material an.` : '') + (anfragen.length ? ` Zur neuen Zeit liegen ${anfragen.length} offene Anfrage(n) vor; sie können unter „Freigaben“ nur noch abgelehnt werden.` : '');
  return weiter(`/termin/${t.id}?ok=${encodeURIComponent(`Der Termin ist auf ${datumLang(w.datum)}, ${w.beginn} bis ${w.ende} Uhr verlegt.${zusatz}`)}`);
}

// ---------- Bucher: Verlegungswunsch ----------

async function eigenerTermin(env, sitzung, idText) {
  const t = await verlegbar(env, idText);
  return t && t.bucher_id === sitzung.person.id ? t : null;
}

export async function wunschSeite(request, env, sitzung, idText) {
  if (!sitzung.person.darf('termin.anfragen')) return verboten(env, sitzung);
  const t = await eigenerTermin(env, sitzung, idText);
  if (!t) return weiter('/meine-termine');
  return zeige(env, sitzung, 'Verlegung wünschen', formular(sitzung, t, await raeumeLaden(env), startwerte(t),
    { aktion: `/meine-termine/${t.id}/verlegen`, zurueck: '/meine-termine', wunsch: true }), 'meine-termine');
}

export async function wunschAbsenden(request, env, sitzung, idText) {
  if (!sitzung.person.darf('termin.anfragen')) return verboten(env, sitzung);
  const f = await request.formData();
  if (!csrfPruefen(f, sitzung)) return ungueltigesFormular(env, sitzung);
  const t = await eigenerTermin(env, sitzung, idText);
  if (!t) return weiter('/meine-termine');
  const raeume = await raeumeLaden(env);
  const w = lesen(f);
  const { ff, raum } = await zielPruefen(env, t, w, raeume);
  if (Object.keys(ff).length) {
    return zeige(env, sitzung, 'Verlegung wünschen', formular(sitzung, t, raeume, w,
      { aktion: `/meine-termine/${t.id}/verlegen`, zurueck: '/meine-termine', wunsch: true, fehler: 'Bitte prüfen Sie Ihre Angaben.', ff }), 'meine-termine', 400);
  }
  await env.DB.batch([
    env.DB.prepare(`UPDATE verlegung SET status = 'zurueckgezogen', entschieden_am = datetime('now') WHERE termin_id = ? AND status = 'offen'`).bind(t.id),
    env.DB.prepare(`INSERT INTO verlegung (termin_id, raum_id, datum, beginn, ende, nachricht, angefragt_von) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .bind(t.id, raum.id, w.datum, w.beginn, w.ende, w.nachricht, sitzung.person.id),
  ]);
  await protokollieren(env, sitzung.person.id, 'termin', t.id, 'Verlegung gewünscht', null, w);
  await anRollen(env, ['gebaeudemanager', 'buergermeister'], { art: 'verlegung_neu', termin: { id: t.id }, ziel: { ...w, raum_name: raum.bezeichnung } });
  return weiter(`/meine-termine?ok=${encodeURIComponent('Ihr Verlegungswunsch ist eingegangen. Bis zur Freigabe bleibt Ihr bisheriger Termin gültig.')}`);
}

export async function wunschZurueckziehen(request, env, sitzung, idText) {
  const f = await request.formData();
  if (!csrfPruefen(f, sitzung)) return ungueltigesFormular(env, sitzung);
  const t = await eigenerTermin(env, sitzung, idText);
  if (t) {
    await env.DB.prepare(`UPDATE verlegung SET status = 'zurueckgezogen', entschieden_am = datetime('now') WHERE termin_id = ? AND status = 'offen'`).bind(t.id).run();
    await protokollieren(env, sitzung.person.id, 'termin', t.id, 'Verlegungswunsch zurückgezogen');
  }
  return weiter(`/meine-termine?ok=${encodeURIComponent('Ihr Verlegungswunsch ist zurückgezogen. Der bisherige Termin bleibt bestehen.')}`);
}

// ---------- Freigabeseite: offene Verlegungswünsche ----------

export async function wuenscheBlock(env, sitzung) {
  const liste = (await env.DB.prepare(
    `SELECT vl.*, t.titel, t.datum AS alt_datum, t.beginn AS alt_beginn, t.ende AS alt_ende, t.kontakt_name, t.kontakt_telefon, t.kontakt_email,
            ra.bezeichnung AS alt_raum, rn.bezeichnung AS neu_raum, v.name AS verein_name
       FROM verlegung vl JOIN termin t ON t.id = vl.termin_id JOIN raum ra ON ra.id = t.raum_id JOIN raum rn ON rn.id = vl.raum_id
       LEFT JOIN verein v ON v.id = t.verein_id
      WHERE vl.status = 'offen' AND t.status = 'belegt' ORDER BY vl.erstellt_am`
  ).all()).results;
  if (!liste.length) return '';
  for (const x of liste) {
    const andere = await konflikte(env, { raum_id: x.raum_id, datum: x.datum, beginn: x.beginn, ende: x.ende, id: x.termin_id });
    x.belegt = andere.filter((k) => k.status === 'belegt');
    x.anfragen = andere.filter((k) => k.status === 'geplant');
    x.gesperrt = (await sperrenFuer(env, x)).length > 0;
    const zielRaum = await env.DB.prepare('SELECT gebaeude_id FROM raum WHERE id = ?').bind(x.raum_id).first();
    x.material = await terminMaterialPruefen(env, x.termin_id, { gebaeude_id: zielRaum.gebaeude_id, datum: x.datum, beginn: x.beginn, ende: x.ende });
  }
  return html`<section class="karte" aria-labelledby="h-verlegung">
    <h2 id="h-verlegung">Verlegungswünsche <span class="zahl">${liste.length}</span></h2>
    ${liste.map((x) => html`
    <article class="anfrage ${x.belegt.length || x.gesperrt ? 'kollision' : ''}" aria-labelledby="v-${x.id}">
      <h3 id="v-${x.id}">${x.titel}</h3>
      <dl class="angaben">
        <dt>Bisher</dt><dd>${datumLang(x.alt_datum)}, ${x.alt_beginn}–${x.alt_ende} Uhr, ${x.alt_raum}</dd>
        <dt>Gewünscht</dt><dd><strong>${datumLang(x.datum)}, ${x.beginn}–${x.ende} Uhr, ${x.neu_raum}</strong></dd>
        <dt>Von</dt><dd>${x.kontakt_name}${x.verein_name ? ` · ${x.verein_name}` : ''} · <a href="mailto:${x.kontakt_email}">${x.kontakt_email}</a></dd>
        ${x.nachricht ? html`<dt>Nachricht</dt><dd>${x.nachricht}</dd>` : ''}
      </dl>
      ${x.belegt.length ? html`<p class="hinweis fehler">Die gewünschte Zeit ist inzwischen vergeben (${x.belegt.map((k) => `${k.beginn}–${k.ende} ${k.titel}`).join(', ')}). Der Wunsch kann nur abgelehnt werden.</p>` : ''}
      ${x.gesperrt ? html`<p class="hinweis fehler">Der Raum ist zur gewünschten Zeit gesperrt. Der Wunsch kann nur abgelehnt werden.</p>` : ''}
      ${x.material ? html`<p class="hinweis info">Zusatzmaterial: ${x.material} Nach der Freigabe bitte <a href="/termin/${x.termin_id}/material">das Material anpassen</a>.</p>` : ''}
      ${x.anfragen.length ? html`<p class="hinweis info">Zur gewünschten Zeit liegt eine offene Anfrage vor (${x.anfragen.map((k) => k.titel).join(', ')}). Nach der Freigabe kann sie nur noch abgelehnt werden.</p>` : ''}
      <form method="post" action="/freigaben/verlegung/${x.id}">
        <input type="hidden" name="csrf" value="${sitzung.csrf}">
        <div class="feld"><label for="vgrund-${x.id}">Begründung <span class="leise">(nur bei Ablehnung)</span></label>
          <textarea id="vgrund-${x.id}" name="grund" class="kurz" maxlength="1000"></textarea></div>
        <div class="zeile">
          ${x.belegt.length || x.gesperrt ? '' : html`<button class="knopf gruen" type="submit" name="aktion" value="freigeben">Verlegung freigeben</button>`}
          <button class="knopf" type="submit" name="aktion" value="ablehnen">Ablehnen</button>
        </div>
      </form>
    </article>`)}
  </section>`;
}

export async function wunschEntscheiden(request, env, sitzung, idText) {
  const p = sitzung.person;
  if (!p.darf('termin.freigeben')) return verboten(env, sitzung);
  const f = await request.formData();
  if (!csrfPruefen(f, sitzung)) return ungueltigesFormular(env, sitzung);
  const zurueck = (art, text) => weiter(`/freigaben?${art}=${encodeURIComponent(text)}`);
  const x = await env.DB.prepare('SELECT * FROM verlegung WHERE id = ?').bind(Number(idText)).first();
  if (!x || x.status !== 'offen') return zurueck('fehler', 'Über diesen Verlegungswunsch ist schon entschieden.');
  const t = await terminLaden(env, x.termin_id);
  if (!t || t.status !== 'belegt') return zurueck('fehler', 'Der Termin besteht nicht mehr.');
  const aktion = String(f.get('aktion') || '');
  const grund = String(f.get('grund') || '').trim().slice(0, 1000);
  const entscheiden = (status) => env.DB.prepare(`UPDATE verlegung SET status = ?, ablehnungsgrund = ?, entschieden_von = ?, entschieden_am = datetime('now') WHERE id = ?`)
    .bind(status, status === 'abgelehnt' ? grund : '', p.id, x.id).run();
  if (aktion === 'ablehnen') {
    if (!grund) return zurueck('fehler', 'Bitte geben Sie bei einer Ablehnung eine Begründung an.');
    await entscheiden('abgelehnt');
    await protokollieren(env, p.id, 'termin', t.id, 'Verlegungswunsch abgelehnt', null, { grund });
    const b = await env.DB.prepare('SELECT * FROM person WHERE id = ?').bind(t.bucher_id).first();
    const raum = await env.DB.prepare('SELECT bezeichnung FROM raum WHERE id = ?').bind(x.raum_id).first();
    await mailSenden(env, { an: b.email, art: 'verlegung_abgelehnt', person: b, termin: { id: t.id }, ziel: { ...x, raum_name: raum.bezeichnung }, grund });
    return zurueck('ok', `Der Verlegungswunsch zu „${t.titel}“ ist abgelehnt. Der bisherige Termin bleibt bestehen.`);
  }
  if (aktion !== 'freigeben') return zurueck('fehler', 'Unbekannte Aktion.');
  const raeume = await raeumeLaden(env);
  const { ff, raum } = await zielPruefen(env, t, { raum_id: String(x.raum_id), datum: x.datum, beginn: x.beginn, ende: x.ende }, raeume);
  if (Object.keys(ff).length) return zurueck('fehler', `Die Verlegung von „${t.titel}“ ist nicht möglich: ${Object.values(ff)[0]}`);
  const fehler = await ausfuehren(env, p, t, { raum_id: raum.id, datum: x.datum, beginn: x.beginn, ende: x.ende }, { wunsch: true });
  if (fehler) return zurueck('fehler', `Die Verlegung von „${t.titel}“ ist nicht möglich: ${fehler}`);
  await entscheiden('freigegeben');
  return zurueck('ok', `„${t.titel}“ ist auf ${datumKurz(x.datum)}, ${x.beginn} Uhr verlegt. Die buchende Person ist informiert.`);
}
