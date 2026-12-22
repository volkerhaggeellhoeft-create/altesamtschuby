/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Serientermine: anlegen (mit Vorschau der Einzeltermine), ansehen, ändern, absagen.
// Nur für Gebäudemanager und Bürgermeisterin (Recht termin.serie). Serien gelten sofort als freigegeben.
import { html, seite, hinweis, weiter, verboten, ungueltigesFormular } from '../lib/html.js';
import { protokollieren, csrfPruefen } from '../lib/anmeldung.js';
import { jetzt, istDatum, istUhrzeit, plusTage, datumLang, datumKurz, wochentagKurz } from '../lib/zeit.js';
import { konflikte } from '../lib/termine.js';
import { feiertag, seriendaten } from '../lib/serien.js';
import { sperrenFuer } from '../lib/sperren.js';
import { mailSenden } from '../lib/mail.js';

const RHYTHMUS = { woechentlich: 'jede Woche', vierzehntaegig: 'alle 14 Tage', monatlich: 'jeden Monat' };
const WOCHENTAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const MONATSWOCHE = { 1: 'ersten', 2: 'zweiten', 3: 'dritten', 4: 'vierten', 5: 'letzten' };
const MAX_MONATE = 12;

export const rhythmusText = (s) => ({
  monatlich: `jeden ${MONATSWOCHE[s.monatswoche]} ${WOCHENTAGE[s.wochentag]} im Monat`,
  vierzehntaegig: `alle 14 Tage am ${WOCHENTAGE[s.wochentag]}`,
  woechentlich: `jeden ${WOCHENTAGE[s.wochentag]}`,
}[s.rhythmus] || '');

const darf = (sitzung) => sitzung.person.darf('termin.serie');

async function auswahl(env) {
  const [raeume, vereine, bucher] = await Promise.all([
    env.DB.prepare(`SELECT r.id, r.bezeichnung, r.nutzung_von, r.nutzung_bis, g.bezeichnung AS gebaeude_name
      FROM raum r JOIN gebaeude g ON g.id = r.gebaeude_id WHERE r.aktiv = 1 AND g.aktiv = 1 ORDER BY g.bezeichnung, r.bezeichnung`).all(),
    env.DB.prepare('SELECT id, name FROM verein WHERE aktiv = 1 ORDER BY name').all(),
    env.DB.prepare(`SELECT DISTINCT p.id, p.vorname, p.nachname, v.name AS verein_name FROM person p
      JOIN person_rolle pr ON pr.person_id = p.id JOIN rolle r ON r.id = pr.rolle_id LEFT JOIN verein v ON v.id = p.verein_id
      WHERE r.schluessel = 'bucher' AND p.status != 'deaktiviert' ORDER BY p.nachname, p.vorname`).all(),
  ]);
  return { raeume: raeume.results, vereine: vereine.results, bucher: bucher.results };
}

// Formularwerte lesen und prüfen
function lesen(f) {
  const s = (k) => String(f.get(k) || '').trim();
  return { raum_id: s('raum_id'), verein_id: s('verein_id'), bucher_id: s('bucher_id'), titel: s('titel'), beschreibung: s('beschreibung'),
    oeffentlich: f.get('oeffentlich') === '1', beginn: s('beginn'), ende: s('ende'), rhythmus: s('rhythmus'),
    wochentag: s('wochentag'), monatswoche: s('monatswoche'), start: s('start'), bis: s('bis') };
}

function pruefen(w, daten) {
  const ff = {};
  const heute = jetzt().datum;
  const raum = daten.raeume.find((r) => String(r.id) === w.raum_id);
  if (!raum) ff.raum_id = 'Bitte wählen Sie einen Raum.';
  if (!w.titel) ff.titel = 'Bitte geben Sie einen Titel an.';
  if (w.titel.length > 120) ff.titel = 'Der Titel darf höchstens 120 Zeichen haben.';
  if (!RHYTHMUS[w.rhythmus]) ff.rhythmus = 'Bitte wählen Sie, wie oft der Termin stattfindet.';
  if (!/^[0-6]$/.test(w.wochentag)) ff.wochentag = 'Bitte wählen Sie einen Wochentag.';
  if (w.rhythmus === 'monatlich' && !/^[1-5]$/.test(w.monatswoche)) ff.monatswoche = 'Bitte wählen Sie die Woche im Monat.';
  if (!istUhrzeit(w.beginn)) ff.beginn = 'Bitte geben Sie den Beginn an.';
  if (!istUhrzeit(w.ende)) ff.ende = 'Bitte geben Sie das Ende an.';
  if (!ff.beginn && !ff.ende && w.beginn >= w.ende) ff.ende = 'Das Ende muss nach dem Beginn liegen.';
  if (raum && !ff.beginn && !ff.ende && (w.beginn < raum.nutzung_von || w.ende > raum.nutzung_bis))
    ff.beginn = `Der Raum ist nur von ${raum.nutzung_von} bis ${raum.nutzung_bis} Uhr nutzbar.`;
  if (!istDatum(w.start)) ff.start = 'Bitte geben Sie das erste Datum an.';
  else if (w.start < heute) ff.start = 'Das erste Datum liegt in der Vergangenheit.';
  if (!istDatum(w.bis)) ff.bis = 'Bitte geben Sie das Enddatum an.';
  else if (!ff.start && w.bis < w.start) ff.bis = 'Das Enddatum liegt vor dem ersten Datum.';
  else if (!ff.start && w.bis > plusTage(w.start, MAX_MONATE * 31)) ff.bis = `Eine Serie darf höchstens ${MAX_MONATE} Monate dauern.`;
  return { ff, raum };
}

// Einzeltermine mit Feiertagen und Kollisionen
async function vorschau(env, w, raum) {
  const tage = seriendaten({ rhythmus: w.rhythmus, wochentag: Number(w.wochentag), monatswoche: Number(w.monatswoche) || null, start: w.start, ende: w.bis });
  const liste = [];
  for (const datum of tage) {
    const andere = await konflikte(env, { raum_id: raum.id, datum, beginn: w.beginn, ende: w.ende });
    const gesperrt = (await sperrenFuer(env, { raum_id: raum.id, datum, beginn: w.beginn, ende: w.ende }))
      .map((s) => ({ beginn: '', ende: '', titel: s.grund ? `Raumsperre (${s.grund})` : 'Raumsperre' }));
    liste.push({ datum, feiertag: feiertag(datum), belegt: [...andere.filter((t) => t.status === 'belegt'), ...gesperrt], geplant: andere.filter((t) => t.status === 'geplant') });
  }
  return liste;
}

const fehlerAttr = (ff, k) => (ff[k] ? html`aria-invalid="true" aria-describedby="${k}-fehler"` : '');
const fehlerText = (ff, k) => (ff[k] ? html`<span class="fehlertext" id="${k}-fehler">${ff[k]}</span>` : '');

function formular(sitzung, daten, w, fehler = '', ff = {}) {
  const gebaeude = [...new Set(daten.raeume.map((r) => r.gebaeude_name))];
  const sel = (a, b) => (String(a) === String(b) ? html`selected` : '');
  return html`
  <div class="karte">
    <p><a href="/serien">‹ Alle Serientermine</a></p>
    <h1>Neuer Serientermin</h1>
    <p class="leise">Serientermine gelten sofort als freigegeben. Im nächsten Schritt sehen Sie alle Einzeltermine und können Tage abwählen, zum Beispiel in den Schulferien.</p>
    ${hinweis('fehler', fehler)}
    <form method="post" action="/serien/neu" novalidate>
      <input type="hidden" name="csrf" value="${sitzung.csrf}"><input type="hidden" name="schritt" value="vorschau">
      <fieldset class="feld"><legend><h2>Was und für wen?</h2></legend>
        <div class="feld"><label for="titel">Titel</label><input id="titel" name="titel" type="text" maxlength="120" required value="${w.titel || ''}" ${fehlerAttr(ff, 'titel')}>${fehlerText(ff, 'titel')}</div>
        <div class="raster">
          <div class="feld"><label for="verein_id">Verein <span class="leise">(freiwillig)</span></label>
            <select id="verein_id" name="verein_id"><option value="">Kein Verein</option>
              ${daten.vereine.map((v) => html`<option value="${v.id}" ${sel(w.verein_id, v.id)}>${v.name}</option>`)}</select></div>
          <div class="feld"><label for="bucher_id">Ansprechperson <span class="leise">(freiwillig)</span></label>
            <select id="bucher_id" name="bucher_id"><option value="">Keine (Sie selbst)</option>
              ${daten.bucher.map((b) => html`<option value="${b.id}" ${sel(w.bucher_id, b.id)}>${b.nachname}, ${b.vorname}${b.verein_name ? ` (${b.verein_name})` : ''}</option>`)}</select>
            <span class="hilfe">Die Person sieht die Termine unter „Meine Termine“ und kann einzelne Tage absagen.</span></div>
        </div>
        <div class="feld"><label for="beschreibung">Beschreibung <span class="leise">(freiwillig)</span></label><textarea id="beschreibung" name="beschreibung" maxlength="2000">${w.beschreibung || ''}</textarea></div>
        <label class="haken"><input type="checkbox" name="oeffentlich" value="1" ${w.oeffentlich ? html`checked` : ''}>
          <span><strong>Öffentlich anzeigen.</strong> Ohne Haken steht in der Übersicht nur „Gebucht“.</span></label>
      </fieldset>
      <fieldset class="feld"><legend><h2>Wo und wann?</h2></legend>
        <div class="feld"><label for="raum_id">Raum</label>
          <select id="raum_id" name="raum_id" required ${fehlerAttr(ff, 'raum_id')}><option value="">Bitte wählen</option>
            ${gebaeude.map((g) => html`<optgroup label="${g}">${daten.raeume.filter((r) => r.gebaeude_name === g).map((r) => html`
              <option value="${r.id}" ${sel(w.raum_id, r.id)}>${r.bezeichnung} (nutzbar ${r.nutzung_von} bis ${r.nutzung_bis} Uhr)</option>`)}</optgroup>`)}</select>${fehlerText(ff, 'raum_id')}</div>
        <div class="raster drei">
          <div class="feld"><label for="rhythmus">Wie oft?</label>
            <select id="rhythmus" name="rhythmus" ${fehlerAttr(ff, 'rhythmus')}>${Object.entries(RHYTHMUS).map(([k, t]) => html`<option value="${k}" ${sel(w.rhythmus || 'woechentlich', k)}>${t}</option>`)}</select>${fehlerText(ff, 'rhythmus')}</div>
          <div class="feld"><label for="wochentag">Wochentag</label>
            <select id="wochentag" name="wochentag" ${fehlerAttr(ff, 'wochentag')}>${[1, 2, 3, 4, 5, 6, 0].map((i) => html`<option value="${i}" ${sel(w.wochentag, i)}>${WOCHENTAGE[i]}</option>`)}</select>${fehlerText(ff, 'wochentag')}</div>
          <div class="feld"><label for="monatswoche">Nur bei „jeden Monat“: welcher?</label>
            <select id="monatswoche" name="monatswoche" ${fehlerAttr(ff, 'monatswoche')}>${Object.entries(MONATSWOCHE).map(([k, t]) => html`<option value="${k}" ${sel(w.monatswoche || 1, k)}>der ${t}</option>`)}</select>${fehlerText(ff, 'monatswoche')}</div>
        </div>
        <div class="raster">
          <div class="feld"><label for="beginn">Beginn</label><input id="beginn" name="beginn" type="time" step="900" required value="${w.beginn || ''}" ${fehlerAttr(ff, 'beginn')}>${fehlerText(ff, 'beginn')}</div>
          <div class="feld"><label for="ende">Ende</label><input id="ende" name="ende" type="time" step="900" required value="${w.ende || ''}" ${fehlerAttr(ff, 'ende')}>${fehlerText(ff, 'ende')}</div>
          <div class="feld"><label for="start">Erster Termin ab</label><input id="start" name="start" type="date" required min="${jetzt().datum}" value="${w.start || ''}" ${fehlerAttr(ff, 'start')}>${fehlerText(ff, 'start')}</div>
          <div class="feld"><label for="bis">Letzter Termin bis</label><input id="bis" name="bis" type="date" required value="${w.bis || ''}" ${fehlerAttr(ff, 'bis')}>
            <span class="hilfe">Höchstens ${MAX_MONATE} Monate.</span>${fehlerText(ff, 'bis')}</div>
        </div>
      </fieldset>
      <button class="knopf haupt" type="submit">Einzeltermine anzeigen</button>
    </form>
  </div>`;
}

const versteckt = (w) => html`${Object.entries(w).filter(([k]) => k !== 'oeffentlich').map(([k, v]) => html`<input type="hidden" name="${k}" value="${v}">`)}
  ${w.oeffentlich ? html`<input type="hidden" name="oeffentlich" value="1">` : ''}`;

function vorschauSeite(sitzung, w, raum, liste) {
  const frei = liste.filter((x) => !x.belegt.length);
  return html`
  <div class="karte">
    <h1>Einzeltermine prüfen</h1>
    <p><strong>${w.titel}</strong> · ${raum.bezeichnung} · ${rhythmusText({ ...w, wochentag: Number(w.wochentag), monatswoche: Number(w.monatswoche) })}, ${w.beginn}–${w.ende} Uhr</p>
    <p class="leise">Gesetzliche Feiertage sind schon abgewählt. Nehmen Sie den Haken auch bei Tagen in den Schulferien oder anderen Tagen heraus, an denen der Termin nicht stattfindet. Rot markierte Tage sind schon vergeben oder gesperrt und werden nicht angelegt.</p>
    ${liste.length ? '' : hinweis('fehler', 'In diesem Zeitraum gibt es keinen passenden Tag.')}
    <form method="post" action="/serien/neu">
      <input type="hidden" name="csrf" value="${sitzung.csrf}"><input type="hidden" name="schritt" value="anlegen">
      ${versteckt(w)}
      <fieldset class="feld"><legend class="nur-vorlesen">Einzeltermine</legend>
        <ul class="serienliste">${liste.map((x) => (x.belegt.length ? html`
          <li class="vergeben"><span class="haken-ersatz" aria-hidden="true">✕</span>
            <span><strong>${wochentagKurz(x.datum)} ${datumKurz(x.datum)}</strong> – nicht frei: ${x.belegt.map((t) => (t.beginn ? `${t.beginn}–${t.ende} ${t.titel}` : t.titel)).join(', ')}</span></li>` : html`
          <li><label class="haken"><input type="checkbox" name="daten" value="${x.datum}" ${x.feiertag ? '' : html`checked`}>
            <span><strong>${wochentagKurz(x.datum)} ${datumKurz(x.datum)}</strong>${x.feiertag ? html` <span class="marke-status">Feiertag: ${x.feiertag}</span>` : ''}
            ${x.geplant.length ? html`<br><span class="leise">Hinweis: Es liegt eine Anfrage vor (${x.geplant.map((t) => t.titel).join(', ')}). Sie kann danach nur noch abgelehnt werden.</span>` : ''}</span></label></li>`))}
        </ul>
      </fieldset>
      <div class="zeile">
        <button class="knopf haupt" type="submit" ${frei.length ? '' : html`disabled`}>Ausgewählte Termine anlegen</button>
      </div>
    </form>
    <form method="post" action="/serien/neu" class="zeile oben-abstand">
      <input type="hidden" name="csrf" value="${sitzung.csrf}"><input type="hidden" name="schritt" value="zurueck">${versteckt(w)}
      <button class="knopf" type="submit">Angaben ändern</button>
    </form>
  </div>`;
}

export async function neuSeite(request, env, sitzung) {
  if (!darf(sitzung)) return verboten(env, sitzung);
  return seite({ titel: 'Neuer Serientermin', person: sitzung.person, aktiv: 'serien', umgebung: env.UMGEBUNG,
    inhalt: formular(sitzung, await auswahl(env), { oeffentlich: true, rhythmus: 'woechentlich', wochentag: '2', monatswoche: '1' }) });
}

export async function neuAbsenden(request, env, sitzung) {
  if (!darf(sitzung)) return verboten(env, sitzung);
  const f = await request.formData();
  if (!csrfPruefen(f, sitzung)) return ungueltigesFormular(env, sitzung);
  const w = lesen(f);
  const daten = await auswahl(env);
  const zeige = (inhalt, status = 200) => seite({ titel: 'Neuer Serientermin', person: sitzung.person, aktiv: 'serien', umgebung: env.UMGEBUNG, status, inhalt });
  const { ff, raum } = pruefen(w, daten);
  if (f.get('schritt') === 'zurueck') return zeige(formular(sitzung, daten, w));
  if (Object.keys(ff).length) return zeige(formular(sitzung, daten, w, 'Bitte prüfen Sie Ihre Angaben.', ff), 400);
  const liste = await vorschau(env, w, raum);
  if (f.get('schritt') !== 'anlegen') return zeige(vorschauSeite(sitzung, w, raum, liste));

  // Anlegen: nur gewählte Tage, die zur Serie gehören und frei sind
  const gewaehlt = new Set(f.getAll('daten').map(String));
  const tage = liste.filter((x) => gewaehlt.has(x.datum) && !x.belegt.length).map((x) => x.datum);
  if (!tage.length) return zeige(html`${hinweis('fehler', 'Bitte wählen Sie mindestens einen Termin aus.')}${vorschauSeite(sitzung, w, raum, liste)}`, 400);

  const p = sitzung.person;
  const bucher = daten.bucher.find((b) => String(b.id) === w.bucher_id);
  const kontakt = await env.DB.prepare('SELECT * FROM person WHERE id = ?').bind(bucher ? bucher.id : p.id).first();
  const vereinId = daten.vereine.some((v) => String(v.id) === w.verein_id) ? Number(w.verein_id) : null;
  const s = await env.DB.prepare(
    `INSERT INTO serie (raum_id, verein_id, bucher_id, titel, beschreibung, oeffentlich, beginn, ende, rhythmus, wochentag, monatswoche, start_datum, end_datum, angelegt_von)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`
  ).bind(raum.id, vereinId, bucher ? bucher.id : null, w.titel, w.beschreibung, w.oeffentlich ? 1 : 0, w.beginn, w.ende, w.rhythmus,
    Number(w.wochentag), w.rhythmus === 'monatlich' ? Number(w.monatswoche) : null, tage[0], tage[tage.length - 1], p.id).first();

  const angelegt = [], uebersprungen = [];
  for (const [i, datum] of tage.entries()) {
    try {
      // Nur der erste Termin kommt in den Newsletter; an Serientermine wird nicht jede Woche erinnert.
      await env.DB.prepare(
        `INSERT INTO termin (raum_id, titel, beschreibung, datum, beginn, ende, oeffentlich, status, bucher_id, verein_id,
           kontakt_name, kontakt_telefon, kontakt_email, serie_id, freigabe_person_id, freigabe_am, erinnert_am, newsletter_am)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'belegt', ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'), ${i === 0 ? 'NULL' : "datetime('now')"})`
      ).bind(raum.id, w.titel, w.beschreibung, datum, w.beginn, w.ende, w.oeffentlich ? 1 : 0, kontakt.id, vereinId,
        `${kontakt.vorname} ${kontakt.nachname}`, kontakt.telefon_handy || kontakt.telefon_festnetz || '', kontakt.email, s.id, p.id).run();
      angelegt.push(datum);
    } catch (e) {
      if (/UEBERSCHNEIDUNG|GESPERRT/.test(String(e?.message || e))) uebersprungen.push(datum); else throw e;
    }
  }
  await protokollieren(env, p.id, 'serie', s.id, `angelegt mit ${angelegt.length} Terminen`, null, { ...w, tage: angelegt });
  if (bucher && bucher.id !== p.id) {
    await mailSenden(env, { an: kontakt.email, art: 'serie_angelegt', person: kontakt, serie: { id: s.id }, daten: angelegt });
  }
  const text = `Die Serie „${w.titel}“ ist mit ${angelegt.length} Terminen angelegt.${uebersprungen.length ? ` ${uebersprungen.length} Tag(e) waren inzwischen vergeben und wurden ausgelassen.` : ''}`;
  return weiter(`/serien/${s.id}?ok=${encodeURIComponent(text)}`);
}

// ---------- Liste und Einzelansicht ----------

export async function liste(request, env, sitzung) {
  if (!darf(sitzung)) return verboten(env, sitzung);
  const url = new URL(request.url);
  const heute = jetzt().datum;
  const serien = (await env.DB.prepare(
    `SELECT s.*, r.bezeichnung AS raum_name, v.name AS verein_name,
       (SELECT min(datum) FROM termin t WHERE t.serie_id = s.id AND t.status = 'belegt' AND t.datum >= ?1) AS naechster,
       (SELECT count(*) FROM termin t WHERE t.serie_id = s.id AND t.status = 'belegt' AND t.datum >= ?1) AS offen
     FROM serie s JOIN raum r ON r.id = s.raum_id LEFT JOIN verein v ON v.id = s.verein_id
     ORDER BY s.status, s.end_datum < ?1, s.start_datum`
  ).bind(heute).all()).results;
  const laufend = serien.filter((s) => s.status === 'aktiv' && s.offen > 0);
  const beendet = serien.filter((s) => !(s.status === 'aktiv' && s.offen > 0)).slice(0, 20);
  const tabelle = (rows) => html`<div class="tabelle-rahmen handy-karten"><table>
    <thead><tr><th scope="col">Serie</th><th scope="col">Rhythmus</th><th scope="col">Raum</th><th scope="col">Zeitraum</th><th scope="col">Nächster Termin</th></tr></thead>
    <tbody>${rows.map((s) => html`<tr>
      <td><a href="/serien/${s.id}">${s.titel}</a>${s.verein_name ? html`<br><span class="leise">${s.verein_name}</span>` : ''}</td>
      <td>${rhythmusText(s)}<br><span class="leise">${s.beginn}–${s.ende} Uhr</span></td>
      <td>${s.raum_name}</td>
      <td>${datumKurz(s.start_datum)} bis ${datumKurz(s.end_datum)}</td>
      <td>${s.naechster ? html`${datumKurz(s.naechster)}<br><span class="leise">noch ${s.offen} Termin(e)</span>` : html`<span class="marke-status ${s.status === 'abgesagt' ? 'abgesagt' : ''}">${s.status === 'abgesagt' ? 'abgesagt' : 'beendet'}</span>`}</td>
    </tr>`)}</tbody></table></div>`;
  return seite({ titel: 'Serientermine', person: sitzung.person, aktiv: 'serien', umgebung: env.UMGEBUNG, inhalt: html`
    <div class="karte">
      <div class="zeile zwischen"><h1>Serientermine</h1><a class="knopf haupt" href="/serien/neu">Neue Serie</a></div>
      ${hinweis('ok', url.searchParams.get('ok'))}
      ${laufend.length ? tabelle(laufend) : html`<p>Es gibt noch keine laufenden Serientermine.</p>`}
    </div>
    ${beendet.length ? html`<div class="karte"><h2>Beendet oder abgesagt</h2>${tabelle(beendet)}</div>` : ''}` });
}

async function serieLaden(env, id) {
  return env.DB.prepare(`SELECT s.*, r.bezeichnung AS raum_name, v.name AS verein_name, b.vorname AS b_vorname, b.nachname AS b_nachname
    FROM serie s JOIN raum r ON r.id = s.raum_id LEFT JOIN verein v ON v.id = s.verein_id LEFT JOIN person b ON b.id = s.bucher_id WHERE s.id = ?`).bind(id).first();
}

export async function ansicht(request, env, sitzung, idText, meldung = '') {
  if (!darf(sitzung)) return verboten(env, sitzung);
  const s = await serieLaden(env, Number(idText));
  if (!s) return weiter('/serien');
  const url = new URL(request.url);
  const heute = jetzt().datum;
  const daten = await auswahl(env);
  const termine = (await env.DB.prepare('SELECT * FROM termin WHERE serie_id = ? ORDER BY datum').bind(s.id).all()).results;
  const sel = (a, b) => (String(a ?? '') === String(b) ? html`selected` : '');
  const csrf = html`<input type="hidden" name="csrf" value="${sitzung.csrf}">`;
  const offene = termine.filter((t) => t.status === 'belegt' && t.datum >= heute);
  return seite({ titel: s.titel, person: sitzung.person, aktiv: 'serien', umgebung: env.UMGEBUNG, inhalt: html`
    <div class="karte">
      <p><a href="/serien">‹ Alle Serientermine</a></p>
      <h1>${s.titel} ${s.status === 'abgesagt' ? html`<span class="marke-status abgesagt">abgesagt</span>` : ''}</h1>
      ${hinweis('ok', url.searchParams.get('ok'))}${hinweis('fehler', url.searchParams.get('fehler'))}${meldung}
      <dl class="angaben">
        <dt>Rhythmus</dt><dd>${rhythmusText(s)}, ${s.beginn}–${s.ende} Uhr</dd>
        <dt>Raum</dt><dd>${s.raum_name}</dd>
        <dt>Zeitraum</dt><dd>${datumLang(s.start_datum)} bis ${datumLang(s.end_datum)}</dd>
        <dt>Verein</dt><dd>${s.verein_name || '–'}</dd>
        <dt>Ansprechperson</dt><dd>${s.b_vorname ? `${s.b_vorname} ${s.b_nachname}` : '–'}</dd>
        <dt>Anzeige</dt><dd>${s.oeffentlich ? 'öffentlich' : 'nicht öffentlich (nur „Gebucht“)'}</dd>
      </dl>
    </div>

    <div class="karte">
      <h2>Einzeltermine</h2>
      <div class="tabelle-rahmen handy-karten"><table>
        <thead><tr><th scope="col">Datum</th><th scope="col">Status</th><th scope="col"><span class="nur-vorlesen">Aktion</span></th></tr></thead>
        <tbody>${termine.map((t) => html`<tr>
          <td>${wochentagKurz(t.datum)} ${datumKurz(t.datum)}${feiertag(t.datum) ? html`<br><span class="leise">${feiertag(t.datum)}</span>` : ''}</td>
          <td><span class="marke-status ${t.status}">${t.status === 'belegt' ? (t.datum < heute ? 'stattgefunden' : 'findet statt') : 'abgesagt'}</span></td>
          <td>${t.status === 'belegt' && t.datum >= heute ? html`<form method="post" action="/serien/${s.id}/termin/${t.id}/absagen">${csrf}
            <button class="knopf klein" type="submit" aria-label="Termin am ${datumKurz(t.datum)} absagen">Diesen Tag absagen</button></form>
            <a class="knopf klein" href="/termin/${t.id}/verlegen" aria-label="Termin am ${datumKurz(t.datum)} verlegen">Verlegen</a>` : ''}</td>
        </tr>`)}</tbody></table></div>
    </div>

    ${s.status === 'aktiv' && offene.length ? html`
    <div class="karte">
      <h2>Serie ändern</h2>
      <p class="leise">Die Änderungen gelten für alle kommenden Termine (${offene.length}). Für eine andere Uhrzeit oder einen anderen Raum sagen Sie die Serie ab und legen sie neu an.</p>
      <form method="post" action="/serien/${s.id}/aendern">${csrf}
        <div class="feld"><label for="titel">Titel</label><input id="titel" name="titel" type="text" maxlength="120" required value="${s.titel}"></div>
        <div class="raster">
          <div class="feld"><label for="verein_id">Verein</label><select id="verein_id" name="verein_id"><option value="">Kein Verein</option>
            ${daten.vereine.map((v) => html`<option value="${v.id}" ${sel(s.verein_id, v.id)}>${v.name}</option>`)}</select></div>
          <div class="feld"><label for="bucher_id">Ansprechperson</label><select id="bucher_id" name="bucher_id"><option value="">Keine</option>
            ${daten.bucher.map((b) => html`<option value="${b.id}" ${sel(s.bucher_id, b.id)}>${b.nachname}, ${b.vorname}</option>`)}</select></div>
        </div>
        <div class="feld"><label for="beschreibung">Beschreibung</label><textarea id="beschreibung" name="beschreibung" maxlength="2000">${s.beschreibung}</textarea></div>
        <label class="haken"><input type="checkbox" name="oeffentlich" value="1" ${s.oeffentlich ? html`checked` : ''}><span>Öffentlich anzeigen</span></label>
        <p><button class="knopf haupt" type="submit">Änderungen speichern</button></p>
      </form>
    </div>
    <div class="karte">
      <h2>Ganze Serie absagen</h2>
      <p>Alle ${offene.length} kommenden Termine werden abgesagt und die Räume wieder frei. Vergangene Termine bleiben zur Übersicht stehen.</p>
      <form method="post" action="/serien/${s.id}/absagen">${csrf}
        <label class="haken"><input type="checkbox" name="sicher" value="1" required><span>Ja, ich möchte die ganze Serie absagen.</span></label>
        <p><button class="knopf" type="submit">Serie absagen</button></p>
      </form>
    </div>` : ''}` });
}

export async function aendern(request, env, sitzung, idText) {
  if (!darf(sitzung)) return verboten(env, sitzung);
  const f = await request.formData();
  if (!csrfPruefen(f, sitzung)) return ungueltigesFormular(env, sitzung);
  const s = await serieLaden(env, Number(idText));
  if (!s || s.status !== 'aktiv') return weiter('/serien');
  const daten = await auswahl(env);
  const titel = String(f.get('titel') || '').trim().slice(0, 120);
  if (!titel) return weiter(`/serien/${s.id}?fehler=${encodeURIComponent('Bitte geben Sie einen Titel an.')}`);
  const beschreibung = String(f.get('beschreibung') || '').trim().slice(0, 2000);
  const oeffentlich = f.get('oeffentlich') === '1' ? 1 : 0;
  const vereinId = daten.vereine.some((v) => String(v.id) === String(f.get('verein_id'))) ? Number(f.get('verein_id')) : null;
  const bucher = daten.bucher.find((b) => String(b.id) === String(f.get('bucher_id')));
  const kontakt = await env.DB.prepare('SELECT * FROM person WHERE id = ?').bind(bucher ? bucher.id : s.angelegt_von).first();
  await env.DB.batch([
    env.DB.prepare(`UPDATE serie SET titel = ?, beschreibung = ?, oeffentlich = ?, verein_id = ?, bucher_id = ?, geaendert_am = datetime('now') WHERE id = ?`)
      .bind(titel, beschreibung, oeffentlich, vereinId, bucher ? bucher.id : null, s.id),
    env.DB.prepare(`UPDATE termin SET titel = ?, beschreibung = ?, oeffentlich = ?, verein_id = ?, bucher_id = ?, kontakt_name = ?, kontakt_telefon = ?, kontakt_email = ?, geaendert_am = datetime('now')
      WHERE serie_id = ? AND status = 'belegt' AND datum >= ?`)
      .bind(titel, beschreibung, oeffentlich, vereinId, kontakt.id, `${kontakt.vorname} ${kontakt.nachname}`, kontakt.telefon_handy || kontakt.telefon_festnetz || '', kontakt.email, s.id, jetzt().datum),
  ]);
  await protokollieren(env, sitzung.person.id, 'serie', s.id, 'geändert', { titel: s.titel, oeffentlich: s.oeffentlich, bucher_id: s.bucher_id }, { titel, oeffentlich, bucher_id: bucher?.id ?? null });
  return weiter(`/serien/${s.id}?ok=${encodeURIComponent('Die Änderungen sind gespeichert.')}`);
}

export async function serieAbsagen(request, env, sitzung, idText) {
  if (!darf(sitzung)) return verboten(env, sitzung);
  const f = await request.formData();
  if (!csrfPruefen(f, sitzung)) return ungueltigesFormular(env, sitzung);
  const s = await serieLaden(env, Number(idText));
  if (!s || s.status !== 'aktiv') return weiter('/serien');
  if (f.get('sicher') !== '1') return weiter(`/serien/${s.id}?fehler=${encodeURIComponent('Bitte bestätigen Sie die Absage mit dem Haken.')}`);
  const heute = jetzt().datum;
  const anzahl = (await env.DB.prepare(`SELECT count(*) AS n FROM termin WHERE serie_id = ? AND status = 'belegt' AND datum >= ?`).bind(s.id, heute).first()).n;
  await env.DB.batch([
    env.DB.prepare(`UPDATE termin SET status = 'abgesagt', geaendert_am = datetime('now') WHERE serie_id = ? AND status = 'belegt' AND datum >= ?`).bind(s.id, heute),
    env.DB.prepare(`UPDATE serie SET status = 'abgesagt', geaendert_am = datetime('now') WHERE id = ?`).bind(s.id),
  ]);
  await protokollieren(env, sitzung.person.id, 'serie', s.id, `abgesagt (${anzahl} kommende Termine)`);
  if (s.bucher_id && s.bucher_id !== sitzung.person.id) {
    const b = await env.DB.prepare('SELECT * FROM person WHERE id = ?').bind(s.bucher_id).first();
    await mailSenden(env, { an: b.email, art: 'serie_abgesagt', person: b, serie: { id: s.id }, anzahl });
  }
  return weiter(`/serien/${s.id}?ok=${encodeURIComponent(`Die Serie ist abgesagt. ${anzahl} kommende Termine wurden abgesagt.`)}`);
}

export async function tagAbsagen(request, env, sitzung, idText, terminText) {
  if (!darf(sitzung)) return verboten(env, sitzung);
  const f = await request.formData();
  if (!csrfPruefen(f, sitzung)) return ungueltigesFormular(env, sitzung);
  const t = await env.DB.prepare(`SELECT * FROM termin WHERE id = ? AND serie_id = ?`).bind(Number(terminText), Number(idText)).first();
  if (!t || t.status !== 'belegt' || t.datum < jetzt().datum) return weiter(`/serien/${idText}?fehler=${encodeURIComponent('Dieser Termin kann nicht mehr abgesagt werden.')}`);
  await env.DB.prepare(`UPDATE termin SET status = 'abgesagt', geaendert_am = datetime('now') WHERE id = ?`).bind(t.id).run();
  await protokollieren(env, sitzung.person.id, 'termin', t.id, 'Serientermin abgesagt (Gemeinde)');
  if (t.bucher_id !== sitzung.person.id) {
    const b = await env.DB.prepare('SELECT * FROM person WHERE id = ?').bind(t.bucher_id).first();
    await mailSenden(env, { an: b.email, art: 'serientermin_abgesagt', person: b, termin: { id: t.id } });
  }
  return weiter(`/serien/${idText}?ok=${encodeURIComponent(`Der Termin am ${datumLang(t.datum)} ist abgesagt. Der Raum ist wieder frei.`)}`);
}
