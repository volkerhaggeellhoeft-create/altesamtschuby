/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Raum anfragen (Bucher, Gebäudemanager, Bürgermeisterin) und eigene Termine verwalten.
import { G } from '../lib/gemeinde.js';
import { html, seite, hinweis, weiter, verboten, ungueltigesFormular } from '../lib/html.js';
import { protokollieren, csrfPruefen } from '../lib/anmeldung.js';
import { jetzt, istDatum, istUhrzeit, plusTage, datumLang, datumKurz } from '../lib/zeit.js';
import { konflikte, STATUS_TEXT } from '../lib/termine.js';
import { sperrenFuer } from '../lib/sperren.js';
import { materialAlle, materialFelder, auswahlLesen, auswahlPruefen, verfuegbarkeit, materialSpeichern } from '../lib/material.js';
import { eigeneVeranstaltungen, darfBearbeiten } from '../lib/veranstaltungen.js';
import { anRollen, mailSenden } from '../lib/mail.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VORLAUF_TAGE = 548; // höchstens etwa 18 Monate im Voraus

async function auswahl(env) {
  const [raeume, catering, vereine, material] = await Promise.all([
    env.DB.prepare(`SELECT r.id, r.bezeichnung, r.gebaeude_id, r.nutzung_von, r.nutzung_bis, g.bezeichnung AS gebaeude_name
      FROM raum r JOIN gebaeude g ON g.id = r.gebaeude_id WHERE r.aktiv = 1 AND g.aktiv = 1 ORDER BY g.bezeichnung, r.bezeichnung`).all(),
    env.DB.prepare(`SELECT * FROM kontakt WHERE art = 'catering' AND aktiv = 1 ORDER BY name`).all(),
    env.DB.prepare('SELECT id, name FROM verein WHERE aktiv = 1 ORDER BY name').all(),
    materialAlle(env),
  ]);
  return { raeume: raeume.results, catering: catering.results, vereine: vereine.results, material };
}

function formular(sitzung, { raeume, catering, vereine, material }, w, fehler = '', ff = {}) {
  const p = sitzung.person;
  const fehlerAttr = (k) => (ff[k] ? html`aria-invalid="true" aria-describedby="${k}-fehler"` : '');
  const fehlerText = (k) => (ff[k] ? html`<span class="fehlertext" id="${k}-fehler">${ff[k]}</span>` : '');
  const gebaeude = [...new Set(raeume.map((r) => r.gebaeude_name))];
  const gewaehlt = (w.catering || []).map(String);
  return html`
  <div class="karte">
    <h1>Raum anfragen</h1>
    <p class="leise">Jede Anfrage wird vom Gebäudemanagement oder ${G.bm.dativ} geprüft. Bis zur Freigabe steht der Termin als „geplant“ in der Übersicht.</p>
    ${hinweis('fehler', fehler)}
    ${raeume.length ? '' : hinweis('info', 'Es sind noch keine Räume freigeschaltet. Bitte versuchen Sie es später erneut.')}
    <form method="post" action="/buchen" novalidate>
      <input type="hidden" name="csrf" value="${sitzung.csrf}">
      <fieldset class="feld"><legend><h2>Wann und wo?</h2></legend>
        <div class="feld"><label for="raum_id">Raum</label>
          <select id="raum_id" name="raum_id" required ${fehlerAttr('raum_id')}>
            <option value="">Bitte wählen</option>
            ${gebaeude.map((g) => html`<optgroup label="${g}">${raeume.filter((r) => r.gebaeude_name === g).map((r) => html`
              <option value="${r.id}" ${String(w.raum_id) === String(r.id) ? html`selected` : ''}>${r.bezeichnung} (nutzbar ${r.nutzung_von} bis ${r.nutzung_bis} Uhr)</option>`)}</optgroup>`)}
          </select>${fehlerText('raum_id')}
          <a class="hilfe" href="/raeume" target="_blank" rel="noopener">Angaben zu allen Räumen und zur Barrierefreiheit</a></div>
        <div class="raster drei">
          <div class="feld"><label for="datum">Datum</label><input id="datum" name="datum" type="date" required min="${jetzt().datum}" value="${w.datum || ''}" ${fehlerAttr('datum')}>${fehlerText('datum')}</div>
          <div class="feld"><label for="beginn">Beginn</label><input id="beginn" name="beginn" type="time" step="900" required value="${w.beginn || ''}" ${fehlerAttr('beginn')}>${fehlerText('beginn')}</div>
          <div class="feld"><label for="ende">Ende</label><input id="ende" name="ende" type="time" step="900" required value="${w.ende || ''}" ${fehlerAttr('ende')}>${fehlerText('ende')}</div>
        </div>
      </fieldset>
      <fieldset class="feld"><legend><h2>Was findet statt?</h2></legend>
        <div class="feld"><label for="titel">Titel der Veranstaltung</label><input id="titel" name="titel" type="text" maxlength="120" required value="${w.titel || ''}" ${fehlerAttr('titel')}>${fehlerText('titel')}</div>
        <div class="feld"><label for="beschreibung">Beschreibung <span class="leise">(freiwillig)</span></label><textarea id="beschreibung" name="beschreibung" maxlength="2000">${w.beschreibung || ''}</textarea></div>
        <div class="feld"><label for="verein_id">Verein <span class="leise">(freiwillig)</span></label>
          <select id="verein_id" name="verein_id"><option value="">Kein Verein</option>
            ${vereine.map((v) => html`<option value="${v.id}" ${String(w.verein_id ?? p.verein_id) === String(v.id) ? html`selected` : ''}>${v.name}</option>`)}
          </select></div>
        <label class="haken"><input type="checkbox" name="oeffentlich" value="1" ${w.oeffentlich ? html`checked` : ''}>
          <span><strong>Öffentlich anzeigen.</strong> Titel und Verein sind dann in der Raumübersicht für alle sichtbar. Ohne Haken steht dort nur „Gebucht“.</span></label>
      </fieldset>
      ${materialFelder(material, w.material || [], ff.material)}
      <fieldset class="feld"><legend><h2>Catering <span class="leise">(freiwillig)</span></h2></legend>
        ${catering.length ? html`
          <p class="hilfe">Wählen Sie Anbieter aus, die nach der Freigabe eine Anfrage mit Ihren Kontaktdaten bekommen sollen. Die Absprache treffen Sie danach direkt mit dem Anbieter.</p>
          ${catering.map((k) => html`<label class="haken"><input type="checkbox" name="catering" value="${k.id}" ${gewaehlt.includes(String(k.id)) ? html`checked` : ''}>
            <span>${k.firma || k.name}${k.firma && k.name ? html` <span class="leise">(${k.name})</span>` : ''}${k.ort ? html` <span class="leise">· ${k.ort}</span>` : ''}</span></label>`)}`
        : html`<p class="leise">Zurzeit sind keine Catering-Anbieter hinterlegt.</p>`}
      </fieldset>
      <fieldset class="feld"><legend><h2>Kontakt für Rückfragen</h2></legend>
        <div class="raster drei">
          <div class="feld"><label for="kontakt_name">Name</label><input id="kontakt_name" name="kontakt_name" type="text" required value="${w.kontakt_name ?? `${p.vorname} ${p.nachname}`}" ${fehlerAttr('kontakt_name')}>${fehlerText('kontakt_name')}</div>
          <div class="feld"><label for="kontakt_telefon">Telefon</label><input id="kontakt_telefon" name="kontakt_telefon" type="tel" required value="${w.kontakt_telefon ?? (p.telefon_handy || p.telefon_festnetz)}" ${fehlerAttr('kontakt_telefon')}>${fehlerText('kontakt_telefon')}</div>
          <div class="feld"><label for="kontakt_email">E-Mail</label><input id="kontakt_email" name="kontakt_email" type="email" required value="${w.kontakt_email ?? p.email}" ${fehlerAttr('kontakt_email')}>${fehlerText('kontakt_email')}</div>
        </div>
      </fieldset>
      <button class="knopf haupt" type="submit">Anfrage absenden</button>
    </form>
  </div>`;
}

export async function buchenSeite(request, env, sitzung) {
  if (!sitzung.person.darf('termin.anfragen')) return verboten(env, sitzung);
  const url = new URL(request.url);
  const w = { oeffentlich: true, raum_id: url.searchParams.get('raum') || '', datum: url.searchParams.get('datum') || '' };
  return seite({ titel: 'Raum anfragen', person: sitzung.person, aktiv: 'buchen', umgebung: env.UMGEBUNG, inhalt: formular(sitzung, await auswahl(env), w) });
}

export async function buchen(request, env, sitzung) {
  if (!sitzung.person.darf('termin.anfragen')) return verboten(env, sitzung);
  const f = await request.formData();
  if (!csrfPruefen(f, sitzung)) return ungueltigesFormular(env, sitzung);
  const s = (k) => String(f.get(k) || '').trim();
  const w = { raum_id: s('raum_id'), datum: s('datum'), beginn: s('beginn'), ende: s('ende'), titel: s('titel'), beschreibung: s('beschreibung'),
    verein_id: s('verein_id'), oeffentlich: f.get('oeffentlich') === '1', catering: f.getAll('catering').map(String),
    kontakt_name: s('kontakt_name'), kontakt_telefon: s('kontakt_telefon'), kontakt_email: s('kontakt_email') };
  const daten = await auswahl(env);
  w.material = auswahlLesen(f, daten.material);
  const ff = {};
  const raum = daten.raeume.find((r) => String(r.id) === w.raum_id);
  const heute = jetzt();
  if (!raum) ff.raum_id = 'Bitte wählen Sie einen Raum.';
  if (!istDatum(w.datum)) ff.datum = 'Bitte geben Sie ein gültiges Datum an.';
  else if (w.datum < heute.datum) ff.datum = 'Das Datum liegt in der Vergangenheit.';
  else if (w.datum > plusTage(heute.datum, VORLAUF_TAGE)) ff.datum = 'So weit im Voraus kann noch nicht gebucht werden.';
  if (!istUhrzeit(w.beginn)) ff.beginn = 'Bitte geben Sie die Uhrzeit für den Beginn an.';
  if (!istUhrzeit(w.ende)) ff.ende = 'Bitte geben Sie die Uhrzeit für das Ende an.';
  if (!ff.beginn && !ff.ende && w.beginn >= w.ende) ff.ende = 'Das Ende muss nach dem Beginn liegen.';
  if (!ff.beginn && !ff.datum && w.datum === heute.datum && w.beginn <= heute.uhrzeit) ff.beginn = 'Der Beginn liegt in der Vergangenheit.';
  if (raum && !ff.beginn && !ff.ende && (w.beginn < raum.nutzung_von || w.ende > raum.nutzung_bis))
    ff.beginn = `Der Raum ist nur von ${raum.nutzung_von} bis ${raum.nutzung_bis} Uhr nutzbar.`;
  if (!w.titel) ff.titel = 'Bitte geben Sie einen Titel an.';
  if (w.titel.length > 120) ff.titel = 'Der Titel darf höchstens 120 Zeichen haben.';
  if (!w.kontakt_name) ff.kontakt_name = 'Bitte geben Sie einen Namen an.';
  if (!w.kontakt_telefon) ff.kontakt_telefon = 'Bitte geben Sie eine Telefonnummer an.';
  if (!EMAIL.test(w.kontakt_email)) ff.kontakt_email = 'Bitte geben Sie eine gültige E-Mail-Adresse an.';
  const cateringIds = w.catering.filter((id) => daten.catering.some((k) => String(k.id) === id)).map(Number);

  let andere = [];
  if (!Object.keys(ff).length) {
    andere = await konflikte(env, { raum_id: raum.id, datum: w.datum, beginn: w.beginn, ende: w.ende });
    if (andere.some((t) => t.status === 'belegt')) ff.beginn = 'Der Raum ist zu dieser Zeit schon vergeben. Bitte wählen Sie eine andere Zeit oder einen anderen Raum.';
    const gesperrt = await sperrenFuer(env, { raum_id: raum.id, datum: w.datum, beginn: w.beginn, ende: w.ende });
    if (gesperrt.length) {
      const s = gesperrt[0];
      ff.beginn = `Der Raum ist in dieser Zeit gesperrt${s.oeffentlich && s.grund ? ` (${s.grund})` : ''}. Bitte wählen Sie eine andere Zeit oder einen anderen Raum.`;
    }
    if (!ff.beginn && w.material.length) {
      const fehler = auswahlPruefen(w.material, await verfuegbarkeit(env, { gebaeude_id: raum.gebaeude_id, datum: w.datum, beginn: w.beginn, ende: w.ende }));
      if (fehler) ff.material = fehler;
    }
  }
  if (Object.keys(ff).length) {
    return seite({ titel: 'Raum anfragen', person: sitzung.person, aktiv: 'buchen', umgebung: env.UMGEBUNG, status: 400,
      inhalt: formular(sitzung, daten, w, 'Bitte prüfen Sie Ihre Angaben.', ff) });
  }

  const vereinId = daten.vereine.some((v) => String(v.id) === w.verein_id) ? Number(w.verein_id) : null;
  const neu = await env.DB.prepare(
    `INSERT INTO termin (raum_id, titel, beschreibung, datum, beginn, ende, oeffentlich, status, bucher_id, verein_id, kontakt_name, kontakt_telefon, kontakt_email)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'geplant', ?, ?, ?, ?, ?) RETURNING id`
  ).bind(raum.id, w.titel, w.beschreibung, w.datum, w.beginn, w.ende, w.oeffentlich ? 1 : 0, sitzung.person.id, vereinId,
    w.kontakt_name, w.kontakt_telefon, w.kontakt_email).first();
  if (cateringIds.length) {
    await env.DB.batch(cateringIds.map((k) => env.DB.prepare('INSERT INTO termin_catering (termin_id, kontakt_id) VALUES (?, ?)').bind(neu.id, k)));
  }
  if (w.material.length) await materialSpeichern(env, neu.id, w.material);
  await protokollieren(env, sitzung.person.id, 'termin', neu.id, 'angefragt', null, { ...w, catering: cateringIds });
  await anRollen(env, ['gebaeudemanager', 'buergermeister'], { art: 'anfrage_neu', termin: { ...w, id: neu.id, raum_name: raum.bezeichnung }, link: `${new URL(request.url).origin}/freigaben` });

  const text = andere.length
    ? 'Ihre Anfrage ist eingegangen. Für diese Zeit liegt schon eine andere Anfrage vor; die Gemeinde entscheidet und meldet sich bei Ihnen.'
    : 'Ihre Anfrage ist eingegangen. Sie bekommen eine Nachricht, sobald sie freigegeben ist.';
  return weiter(`/meine-termine?ok=${encodeURIComponent(text)}`);
}

// ---------- Meine Termine ----------

export async function meineTermine(request, env, sitzung) {
  if (!sitzung.person.darf('termin.anfragen')) return verboten(env, sitzung);
  const url = new URL(request.url);
  const heute = jetzt().datum;
  const liste = (await env.DB.prepare(
    `SELECT t.*, r.bezeichnung AS raum_name, g.bezeichnung AS gebaeude_name,
            (SELECT group_concat(COALESCE(NULLIF(k.firma, ''), k.name), ', ') FROM termin_catering tc JOIN kontakt k ON k.id = tc.kontakt_id WHERE tc.termin_id = t.id) AS catering,
            (SELECT group_concat(tm.anzahl || ' × ' || m.bezeichnung, ', ') FROM termin_material tm JOIN material m ON m.id = tm.material_id WHERE tm.termin_id = t.id) AS material,
            (SELECT vl.datum || ', ' || vl.beginn || '–' || vl.ende || ' Uhr, ' || rv.bezeichnung FROM verlegung vl JOIN raum rv ON rv.id = vl.raum_id WHERE vl.termin_id = t.id AND vl.status = 'offen') AS wunsch
       FROM termin t JOIN raum r ON r.id = t.raum_id JOIN gebaeude g ON g.id = r.gebaeude_id
      WHERE t.bucher_id = ? AND t.datum >= ? ORDER BY t.datum, t.beginn`
  ).bind(sitzung.person.id, plusTage(heute, -90)).all()).results;
  const veranstaltungen = await eigeneVeranstaltungen(env, sitzung.person);
  const kommend = liste.filter((t) => t.datum >= heute);
  const vergangen = liste.filter((t) => t.datum < heute).reverse();
  const zeile = (t, absagbar) => html`
    <tr><td>${datumKurz(t.datum)}<br><span class="leise">${t.beginn}–${t.ende} Uhr</span></td>
      <td><a href="/termin/${t.id}">${t.titel}</a>${t.serie_id ? html` <span class="marke-status">Serie</span>` : ''}${t.oeffentlich ? '' : html`<br><span class="leise">nicht öffentlich</span>`}${t.catering ? html`<br><span class="leise">Catering: ${t.catering}</span>` : ''}${t.material ? html`<br><span class="leise">Material: ${t.material}</span>` : ''}</td>
      <td>${t.raum_name}<br><span class="leise">${t.gebaeude_name}</span></td>
      <td><span class="marke-status ${t.status}">${STATUS_TEXT[t.status]}</span>${t.ablehnungsgrund ? html`<br><span class="leise">Grund: ${t.ablehnungsgrund}</span>` : ''}
        ${t.wunsch && t.status === 'belegt' ? html`<br><span class="leise">Verlegung gewünscht auf ${datumKurz(t.wunsch.slice(0, 10))}${t.wunsch.slice(10)} (wartet auf Freigabe)</span>` : ''}</td>
      <td>${absagbar && (t.status === 'geplant' || t.status === 'belegt') ? html`
        <form method="post" action="/meine-termine/${t.id}/absagen"><input type="hidden" name="csrf" value="${sitzung.csrf}">
          <button class="knopf klein" type="submit" aria-label="Termin ${t.titel} am ${datumKurz(t.datum)} absagen">${t.status === 'geplant' ? 'Anfrage zurückziehen' : 'Absagen'}</button></form>
        ${t.status === 'belegt' ? (t.wunsch ? html`<form method="post" action="/meine-termine/${t.id}/verlegen/zurueckziehen"><input type="hidden" name="csrf" value="${sitzung.csrf}">
          <button class="knopf klein" type="submit" aria-label="Verlegungswunsch für ${t.titel} zurückziehen">Wunsch zurückziehen</button></form>`
          : html`<a class="knopf klein" href="/meine-termine/${t.id}/verlegen" aria-label="Verlegung für ${t.titel} am ${datumKurz(t.datum)} wünschen">Verlegen</a>`) : ''}` : ''}</td></tr>`;
  const tabelle = (rows, absagbar) => html`<div class="tabelle-rahmen handy-karten"><table>
    <thead><tr><th scope="col">Datum</th><th scope="col">Veranstaltung</th><th scope="col">Raum</th><th scope="col">Status</th><th scope="col"><span class="nur-vorlesen">Aktion</span></th></tr></thead>
    <tbody>${rows.map((t) => zeile(t, absagbar))}</tbody></table></div>`;
  return seite({ titel: 'Meine Termine', person: sitzung.person, aktiv: 'meine', umgebung: env.UMGEBUNG, inhalt: html`
    <div class="karte">
      <div class="zeile zwischen"><h1>Meine Termine</h1><a class="knopf haupt" href="/buchen">Raum anfragen</a></div>
      ${hinweis('ok', url.searchParams.get('ok'))}${hinweis('fehler', url.searchParams.get('fehler'))}
      ${kommend.length ? tabelle(kommend, true) : html`<p>Sie haben keine kommenden Termine.</p>`}
    </div>
    ${sitzung.person.darf('veranstaltung.eintragen') ? html`<div class="karte">
      <div class="zeile zwischen"><h2>Veranstaltungen an anderen Orten</h2><a class="knopf" href="/veranstaltungen/neu">Veranstaltung eintragen</a></div>
      ${veranstaltungen.length ? html`<div class="tabelle-rahmen handy-karten"><table>
        <thead><tr><th scope="col">Datum</th><th scope="col">Veranstaltung</th><th scope="col">Ort</th><th scope="col"><span class="nur-vorlesen">Aktion</span></th></tr></thead>
        <tbody>${veranstaltungen.map((x) => html`<tr><td>${datumKurz(x.datum)}<br><span class="leise">${x.beginn}${x.ende ? `–${x.ende}` : ''} Uhr</span></td>
          <td><a href="/veranstaltung/${x.id}">${x.titel}</a><br><span class="leise">${x.verein_name}</span></td><td>${x.ort}</td>
          <td>${darfBearbeiten(x, sitzung.person) ? html`<div class="zeile"><a class="knopf klein" href="/veranstaltung/${x.id}/aendern" aria-label="${x.titel} am ${datumKurz(x.datum)} ändern">Ändern</a>
            <a class="knopf klein" href="/veranstaltung/${x.id}/entfernen" aria-label="${x.titel} am ${datumKurz(x.datum)} entfernen">Entfernen</a></div>` : ''}</td></tr>`)}</tbody></table></div>`
        : html`<p>Zurzeit ist nichts eingetragen.</p>`}</div>` : ''}
    ${vergangen.length ? html`<div class="karte"><h2>Vergangene Termine (90 Tage)</h2>${tabelle(vergangen, false)}</div>` : ''}` });
}

export async function absagen(request, env, sitzung, idText) {
  if (!sitzung.person.darf('termin.anfragen')) return verboten(env, sitzung);
  const f = await request.formData();
  if (!csrfPruefen(f, sitzung)) return ungueltigesFormular(env, sitzung);
  const t = await env.DB.prepare('SELECT * FROM termin WHERE id = ? AND bucher_id = ?').bind(Number(idText), sitzung.person.id).first();
  if (!t || !['geplant', 'belegt'].includes(t.status) || t.datum < jetzt().datum) return weiter('/meine-termine?fehler=' + encodeURIComponent('Dieser Termin kann nicht mehr abgesagt werden.'));
  await env.DB.prepare(`UPDATE termin SET status = 'abgesagt', geaendert_am = datetime('now') WHERE id = ?`).bind(t.id).run();
  await protokollieren(env, sitzung.person.id, 'termin', t.id, t.status === 'geplant' ? 'Anfrage zurückgezogen' : 'abgesagt');
  if (t.status === 'belegt') {
    await anRollen(env, ['gebaeudemanager', 'buergermeister'], { art: 'termin_abgesagt', termin: t });
    // Catering-Anbieter, die schon angefragt wurden, erfahren von der Absage
    const caterer = (await env.DB.prepare(
      'SELECT k.* FROM termin_catering tc JOIN kontakt k ON k.id = tc.kontakt_id WHERE tc.termin_id = ? AND tc.gesendet_am IS NOT NULL'
    ).bind(t.id).all()).results;
    for (const k of caterer) if (k.email) await mailSenden(env, { an: k.email, art: 'catering_absage', kontakt: k, termin: t });
  }
  return weiter(`/meine-termine?ok=${encodeURIComponent(`Der Termin „${t.titel}“ am ${datumLang(t.datum)} ist abgesagt.`)}`);
}
