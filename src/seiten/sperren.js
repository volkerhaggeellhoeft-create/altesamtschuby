/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Raumsperren: anlegen (mit Rückfrage zu betroffenen Buchungen), ansehen, aufheben.
// Nur für Gebäudemanager und Bürgermeisterin (Recht termin.verlegen).
import { html, seite, hinweis, weiter, verboten, ungueltigesFormular } from '../lib/html.js';
import { protokollieren, csrfPruefen } from '../lib/anmeldung.js';
import { jetzt, istDatum, istUhrzeit, datumKurz, datumLang, wochentagKurz } from '../lib/zeit.js';
import { betroffeneTermine, zeitraumText } from '../lib/sperren.js';
import { mailSenden } from '../lib/mail.js';

const darf = (sitzung) => sitzung.person.darf('termin.verlegen');
const zeige = (env, sitzung, titel, inhalt, status = 200) => seite({ titel, person: sitzung.person, aktiv: 'sperren', umgebung: env.UMGEBUNG, status, inhalt });

async function raeumeLaden(env) {
  return (await env.DB.prepare(`SELECT r.id, r.bezeichnung, g.bezeichnung AS gebaeude_name FROM raum r JOIN gebaeude g ON g.id = r.gebaeude_id
    WHERE r.aktiv = 1 AND g.aktiv = 1 ORDER BY g.bezeichnung, r.bezeichnung`).all()).results;
}

function lesen(f, raeume) {
  const s = (k) => String(f.get(k) || '').trim();
  const ids = new Set(f.getAll('raum').map(String));
  return { raeume: raeume.filter((r) => ids.has(String(r.id))).map((r) => r.id), von_datum: s('von_datum'), von_zeit: s('von_zeit'),
    bis_datum: s('bis_datum'), bis_zeit: s('bis_zeit'), grund: s('grund').slice(0, 200), oeffentlich: f.get('oeffentlich') === '1' };
}

function pruefen(w) {
  const ff = {};
  if (!w.raeume.length) ff.raum = 'Bitte wählen Sie mindestens einen Raum.';
  if (!istDatum(w.von_datum)) ff.von_datum = 'Bitte geben Sie an, ab wann der Raum gesperrt ist.';
  else if (w.von_datum < jetzt().datum) ff.von_datum = 'Der Beginn liegt in der Vergangenheit.';
  if (!istDatum(w.bis_datum)) ff.bis_datum = 'Bitte geben Sie an, bis wann der Raum gesperrt ist.';
  if (w.von_zeit && !istUhrzeit(w.von_zeit)) ff.von_zeit = 'Bitte geben Sie eine gültige Uhrzeit an oder lassen Sie das Feld leer.';
  if (w.bis_zeit && !istUhrzeit(w.bis_zeit)) ff.bis_zeit = 'Bitte geben Sie eine gültige Uhrzeit an oder lassen Sie das Feld leer.';
  const von = `${w.von_datum} ${w.von_zeit || '00:00'}`, bis = `${w.bis_datum} ${w.bis_zeit || '24:00'}`;
  if (!ff.von_datum && !ff.bis_datum && !ff.von_zeit && !ff.bis_zeit && von >= bis) ff.bis_datum = 'Das Ende muss nach dem Beginn liegen.';
  return ff;
}

const fehlerAttr = (ff, k) => (ff[k] ? html`aria-invalid="true" aria-describedby="${k}-fehler"` : '');
const fehlerText = (ff, k) => (ff[k] ? html`<span class="fehlertext" id="${k}-fehler">${ff[k]}</span>` : '');

function formular(sitzung, raeume, w, fehler = '', ff = {}) {
  const gebaeude = [...new Set(raeume.map((r) => r.gebaeude_name))];
  return html`
  <div class="karte">
    <p><a href="/sperren">‹ Alle Raumsperren</a></p>
    <h1>Raum sperren</h1>
    <p class="leise">In einem gesperrten Zeitraum kann niemand den Raum anfragen. Liegen dort schon Buchungen, sehen Sie diese im nächsten Schritt, bevor etwas abgesagt wird.</p>
    ${hinweis('fehler', fehler)}
    <form method="post" action="/sperren/neu" novalidate>
      <input type="hidden" name="csrf" value="${sitzung.csrf}"><input type="hidden" name="schritt" value="pruefen">
      <fieldset class="feld" ${ff.raum ? html`aria-describedby="raum-fehler"` : ''}><legend><h2>Welche Räume?</h2></legend>
        ${fehlerText(ff, 'raum')}
        ${gebaeude.map((g) => html`<p class="leise">${g}</p><div class="raster">${raeume.filter((r) => r.gebaeude_name === g).map((r) => html`
          <label class="haken"><input type="checkbox" name="raum" value="${r.id}" ${w.raeume?.includes(r.id) ? html`checked` : ''}><span>${r.bezeichnung}</span></label>`)}</div>`)}
      </fieldset>
      <fieldset class="feld"><legend><h2>Wann?</h2></legend>
        <p class="hilfe">Ohne Uhrzeit gilt der ganze Tag.</p>
        <div class="raster">
          <div class="feld"><label for="von_datum">Gesperrt ab</label><input id="von_datum" name="von_datum" type="date" required min="${jetzt().datum}" value="${w.von_datum || ''}" ${fehlerAttr(ff, 'von_datum')}>${fehlerText(ff, 'von_datum')}</div>
          <div class="feld"><label for="von_zeit">Uhrzeit <span class="leise">(freiwillig)</span></label><input id="von_zeit" name="von_zeit" type="time" step="900" value="${w.von_zeit || ''}" ${fehlerAttr(ff, 'von_zeit')}>${fehlerText(ff, 'von_zeit')}</div>
          <div class="feld"><label for="bis_datum">Gesperrt bis einschließlich</label><input id="bis_datum" name="bis_datum" type="date" required min="${jetzt().datum}" value="${w.bis_datum || ''}" ${fehlerAttr(ff, 'bis_datum')}>${fehlerText(ff, 'bis_datum')}</div>
          <div class="feld"><label for="bis_zeit">Uhrzeit <span class="leise">(freiwillig)</span></label><input id="bis_zeit" name="bis_zeit" type="time" step="900" value="${w.bis_zeit || ''}" ${fehlerAttr(ff, 'bis_zeit')}>${fehlerText(ff, 'bis_zeit')}</div>
        </div>
      </fieldset>
      <fieldset class="feld"><legend><h2>Warum?</h2></legend>
        <div class="feld"><label for="grund">Grund <span class="leise">(freiwillig)</span></label><input id="grund" name="grund" type="text" maxlength="200" value="${w.grund || ''}">
          <span class="hilfe">Zum Beispiel „Renovierung“ oder „Wasserschaden“. Betroffene Bucher erfahren den Grund in der Absage.</span></div>
        <label class="haken"><input type="checkbox" name="oeffentlich" value="1" ${w.oeffentlich ? html`checked` : ''}>
          <span><strong>Grund öffentlich anzeigen.</strong> Ohne Haken steht in der Übersicht nur „Gesperrt“.</span></label>
      </fieldset>
      <button class="knopf haupt" type="submit">Weiter</button>
    </form>
  </div>`;
}

const versteckt = (w) => html`${w.raeume.map((id) => html`<input type="hidden" name="raum" value="${id}">`)}
  ${['von_datum', 'von_zeit', 'bis_datum', 'bis_zeit', 'grund'].map((k) => html`<input type="hidden" name="${k}" value="${w[k]}">`)}
  ${w.oeffentlich ? html`<input type="hidden" name="oeffentlich" value="1">` : ''}`;

const zeitraum = (w) => zeitraumText({ von_datum: w.von_datum, von_zeit: w.von_zeit || '00:00', bis_datum: w.bis_datum, bis_zeit: w.bis_zeit || '24:00' }, datumKurz);

function rueckfrage(sitzung, w, raeume, betroffen, fehler = '') {
  const belegt = betroffen.filter((t) => t.status === 'belegt');
  const geplant = betroffen.filter((t) => t.status === 'geplant');
  const liste = (rows) => html`<ul>${rows.map((t) => html`<li><strong>${wochentagKurz(t.datum)} ${datumKurz(t.datum)}, ${t.beginn}–${t.ende} Uhr</strong>: ${t.titel}
    ${t.verein_name ? html`(${t.verein_name})` : ''} · ${t.raum_name} · ${t.kontakt_name}${t.serie_id ? ' · Serientermin' : ''}</li>`)}</ul>`;
  return html`
  <div class="karte">
    <h1>Betroffene Buchungen</h1>
    <p>Sperre für <strong>${raeume.filter((r) => w.raeume.includes(r.id)).map((r) => r.bezeichnung).join(', ')}</strong>, ${zeitraum(w)}${w.grund ? `, Grund: ${w.grund}` : ''}.</p>
    ${hinweis('fehler', fehler)}
    ${belegt.length ? html`<h2>Diese ${belegt.length} freigegebenen Termine werden abgesagt</h2>${liste(belegt)}` : ''}
    ${geplant.length ? html`<h2>Diese ${geplant.length} offenen Anfragen werden abgelehnt</h2>${liste(geplant)}` : ''}
    <p>Alle Betroffenen bekommen eine Mail mit dem Grund. Bereits angefragte Catering-Anbieter erfahren ebenfalls von der Absage.</p>
    <form method="post" action="/sperren/neu">
      <input type="hidden" name="csrf" value="${sitzung.csrf}"><input type="hidden" name="schritt" value="anlegen">${versteckt(w)}
      <label class="haken"><input type="checkbox" name="sicher" value="1" required><span>Ja, Raum sperren und diese Termine absagen.</span></label>
      <p><button class="knopf haupt" type="submit">Sperre anlegen</button></p>
    </form>
    <form method="post" action="/sperren/neu">
      <input type="hidden" name="csrf" value="${sitzung.csrf}"><input type="hidden" name="schritt" value="zurueck">${versteckt(w)}
      <button class="knopf" type="submit">Angaben ändern</button>
    </form>
  </div>`;
}

export async function neuSeite(request, env, sitzung) {
  if (!darf(sitzung)) return verboten(env, sitzung);
  return zeige(env, sitzung, 'Raum sperren', formular(sitzung, await raeumeLaden(env), { raeume: [] }));
}

export async function neuAbsenden(request, env, sitzung) {
  if (!darf(sitzung)) return verboten(env, sitzung);
  const f = await request.formData();
  if (!csrfPruefen(f, sitzung)) return ungueltigesFormular(env, sitzung);
  const raeume = await raeumeLaden(env);
  const w = lesen(f, raeume);
  if (f.get('schritt') === 'zurueck') return zeige(env, sitzung, 'Raum sperren', formular(sitzung, raeume, w));
  const ff = pruefen(w);
  if (Object.keys(ff).length) return zeige(env, sitzung, 'Raum sperren', formular(sitzung, raeume, w, 'Bitte prüfen Sie Ihre Angaben.', ff), 400);
  const zeiten = { raumIds: w.raeume, vonDatum: w.von_datum, vonZeit: w.von_zeit || '00:00', bisDatum: w.bis_datum, bisZeit: w.bis_zeit || '24:00' };
  const betroffen = await betroffeneTermine(env, zeiten);
  if (betroffen.length && f.get('schritt') !== 'anlegen') return zeige(env, sitzung, 'Betroffene Buchungen', rueckfrage(sitzung, w, raeume, betroffen));
  if (betroffen.length && f.get('sicher') !== '1') {
    return zeige(env, sitzung, 'Betroffene Buchungen', rueckfrage(sitzung, w, raeume, betroffen, 'Bitte bestätigen Sie mit dem Haken, dass diese Termine abgesagt werden.'), 400);
  }

  // Erst die Sperre anlegen (ab dann entstehen keine neuen Anfragen mehr), dann die Betroffenen absagen
  const p = sitzung.person;
  const s = await env.DB.prepare(
    `INSERT INTO sperre (grund, oeffentlich, von_datum, von_zeit, bis_datum, bis_zeit, angelegt_von) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`
  ).bind(w.grund, w.oeffentlich ? 1 : 0, zeiten.vonDatum, zeiten.vonZeit, zeiten.bisDatum, zeiten.bisZeit, p.id).first();
  await env.DB.batch(w.raeume.map((id) => env.DB.prepare('INSERT INTO sperre_raum (sperre_id, raum_id) VALUES (?, ?)').bind(s.id, id)));
  const absagen = await betroffeneTermine(env, zeiten);
  const grundText = `Der Raum ist in dieser Zeit gesperrt${w.grund ? `: ${w.grund}` : ''}.`;
  let abgesagt = 0, abgelehnt = 0;
  for (const t of absagen) {
    const bucher = await env.DB.prepare('SELECT * FROM person WHERE id = ?').bind(t.bucher_id).first();
    if (t.status === 'belegt') {
      await env.DB.prepare(`UPDATE termin SET status = 'abgesagt', sperre_id = ?, ablehnungsgrund = ?, geaendert_am = datetime('now') WHERE id = ?`).bind(s.id, grundText, t.id).run();
      await protokollieren(env, p.id, 'termin', t.id, 'abgesagt wegen Raumsperre', null, { sperre_id: s.id });
      if (bucher && bucher.id !== p.id) await mailSenden(env, { an: bucher.email, art: 'termin_gesperrt', person: bucher, termin: t, grund: w.grund ? `Grund: ${w.grund}.` : '' });
      const caterer = (await env.DB.prepare(
        'SELECT k.* FROM termin_catering tc JOIN kontakt k ON k.id = tc.kontakt_id WHERE tc.termin_id = ? AND tc.gesendet_am IS NOT NULL'
      ).bind(t.id).all()).results;
      for (const k of caterer) if (k.email) await mailSenden(env, { an: k.email, art: 'catering_absage', kontakt: k, termin: t });
      abgesagt++;
    } else {
      await env.DB.prepare(`UPDATE termin SET status = 'abgelehnt', sperre_id = ?, ablehnungsgrund = ?, geaendert_am = datetime('now') WHERE id = ?`).bind(s.id, grundText, t.id).run();
      await protokollieren(env, p.id, 'termin', t.id, 'abgelehnt wegen Raumsperre', null, { sperre_id: s.id });
      if (bucher) await mailSenden(env, { an: bucher.email, art: 'termin_abgelehnt', person: bucher, termin: { ...t, ablehnungsgrund: grundText } });
      abgelehnt++;
    }
  }
  await protokollieren(env, p.id, 'sperre', s.id, 'angelegt', null, { ...w, abgesagt, abgelehnt });
  const teile = [abgesagt && `${abgesagt} Termin(e) abgesagt`, abgelehnt && `${abgelehnt} Anfrage(n) abgelehnt`].filter(Boolean);
  return weiter(`/sperren/${s.id}?ok=${encodeURIComponent(`Die Sperre ist angelegt.${teile.length ? ` ${teile.join(', ')}; die Betroffenen sind per Mail informiert.` : ''}`)}`);
}

// ---------- Liste und Einzelansicht ----------

const RAEUME_SQL = `(SELECT group_concat(r.bezeichnung, ', ') FROM sperre_raum sr JOIN raum r ON r.id = sr.raum_id WHERE sr.sperre_id = s.id)`;

export async function liste(request, env, sitzung) {
  if (!darf(sitzung)) return verboten(env, sitzung);
  const url = new URL(request.url);
  const heute = jetzt().datum;
  const alle = (await env.DB.prepare(`SELECT s.*, ${RAEUME_SQL} AS raeume FROM sperre s ORDER BY s.von_datum, s.von_zeit`).all()).results;
  const aktuell = alle.filter((s) => s.status === 'aktiv' && s.bis_datum >= heute);
  const frueher = alle.filter((s) => !(s.status === 'aktiv' && s.bis_datum >= heute)).reverse().slice(0, 20);
  const tabelle = (rows) => html`<div class="tabelle-rahmen handy-karten"><table>
    <thead><tr><th scope="col">Zeitraum</th><th scope="col">Räume</th><th scope="col">Grund</th><th scope="col">Status</th></tr></thead>
    <tbody>${rows.map((s) => html`<tr>
      <td><a href="/sperren/${s.id}">${zeitraumText(s, datumKurz)}</a></td>
      <td>${s.raeume}</td>
      <td>${s.grund || '–'}${s.grund ? html`<br><span class="leise">${s.oeffentlich ? 'öffentlich' : 'nur intern'}</span>` : ''}</td>
      <td><span class="marke-status ${s.status === 'aufgehoben' ? 'abgesagt' : ''}">${s.status === 'aufgehoben' ? 'aufgehoben' : s.bis_datum < heute ? 'abgelaufen' : 'aktiv'}</span></td>
    </tr>`)}</tbody></table></div>`;
  return zeige(env, sitzung, 'Raumsperren', html`
    <div class="karte">
      <div class="zeile zwischen"><h1>Raumsperren</h1><a class="knopf haupt" href="/sperren/neu">Raum sperren</a></div>
      ${hinweis('ok', url.searchParams.get('ok'))}
      ${aktuell.length ? tabelle(aktuell) : html`<p>Zurzeit ist kein Raum gesperrt.</p>`}
    </div>
    ${frueher.length ? html`<div class="karte"><h2>Abgelaufen oder aufgehoben</h2>${tabelle(frueher)}</div>` : ''}`);
}

async function sperreLaden(env, id) {
  return env.DB.prepare(`SELECT s.*, ${RAEUME_SQL} AS raeume, p.vorname, p.nachname FROM sperre s JOIN person p ON p.id = s.angelegt_von WHERE s.id = ?`).bind(id).first();
}

export async function ansicht(request, env, sitzung, idText) {
  if (!darf(sitzung)) return verboten(env, sitzung);
  const s = await sperreLaden(env, Number(idText));
  if (!s) return weiter('/sperren');
  const url = new URL(request.url);
  const termine = (await env.DB.prepare(`SELECT t.*, r.bezeichnung AS raum_name FROM termin t JOIN raum r ON r.id = t.raum_id WHERE t.sperre_id = ? ORDER BY t.datum, t.beginn`).bind(s.id).all()).results;
  const offen = s.status === 'aktiv' && `${s.bis_datum} ${s.bis_zeit}` > `${jetzt().datum} ${jetzt().uhrzeit}`;
  return zeige(env, sitzung, 'Raumsperre', html`
    <div class="karte">
      <p><a href="/sperren">‹ Alle Raumsperren</a></p>
      <h1>Raumsperre ${s.status === 'aufgehoben' ? html`<span class="marke-status abgesagt">aufgehoben</span>` : ''}</h1>
      ${hinweis('ok', url.searchParams.get('ok'))}${hinweis('fehler', url.searchParams.get('fehler'))}
      <dl class="angaben">
        <dt>Zeitraum</dt><dd>${zeitraumText(s, datumLang)}</dd>
        <dt>Räume</dt><dd>${s.raeume}</dd>
        <dt>Grund</dt><dd>${s.grund || '–'}${s.grund ? ` (${s.oeffentlich ? 'öffentlich sichtbar' : 'nur intern'})` : ''}</dd>
        <dt>Angelegt von</dt><dd>${s.vorname} ${s.nachname}</dd>
      </dl>
    </div>
    ${termine.length ? html`<div class="karte"><h2>Wegen dieser Sperre abgesagt oder abgelehnt</h2>
      <ul>${termine.map((t) => html`<li>${datumKurz(t.datum)}, ${t.beginn}–${t.ende} Uhr: ${t.titel} · ${t.raum_name} · ${t.kontakt_name} (${t.status})</li>`)}</ul></div>` : ''}
    ${offen ? html`<div class="karte">
      <h2>Sperre aufheben</h2>
      <p>Der Raum kann danach wieder angefragt werden. Abgesagte Termine werden nicht wiederhergestellt.</p>
      <form method="post" action="/sperren/${s.id}/aufheben"><input type="hidden" name="csrf" value="${sitzung.csrf}">
        <label class="haken"><input type="checkbox" name="sicher" value="1" required><span>Ja, Sperre aufheben.</span></label>
        <p><button class="knopf" type="submit">Sperre aufheben</button></p>
      </form></div>` : ''}`);
}

export async function aufheben(request, env, sitzung, idText) {
  if (!darf(sitzung)) return verboten(env, sitzung);
  const f = await request.formData();
  if (!csrfPruefen(f, sitzung)) return ungueltigesFormular(env, sitzung);
  const s = await sperreLaden(env, Number(idText));
  if (!s || s.status !== 'aktiv') return weiter('/sperren');
  if (f.get('sicher') !== '1') return weiter(`/sperren/${s.id}?fehler=${encodeURIComponent('Bitte bestätigen Sie mit dem Haken.')}`);
  await env.DB.prepare(`UPDATE sperre SET status = 'aufgehoben', geaendert_am = datetime('now') WHERE id = ?`).bind(s.id).run();
  await protokollieren(env, sitzung.person.id, 'sperre', s.id, 'aufgehoben');
  return weiter(`/sperren/${s.id}?ok=${encodeURIComponent('Die Sperre ist aufgehoben. Der Raum kann wieder angefragt werden.')}`);
}
