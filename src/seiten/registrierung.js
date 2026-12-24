/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Registrierung als Bucher: Formular, Nutzungsregeln bestätigen, E-Mail bestätigen.
// Entschieden wird auf der Freigabeseite (Gebäudemanager und Bürgermeisterin).
import { G } from '../lib/gemeinde.js';
import { html, seite, hinweis, absaetze } from '../lib/html.js';
import { einstellung, protokollieren } from '../lib/anmeldung.js';
import { zufall, sha256Hex } from '../lib/sicherheit.js';
import { erlaubt, absender, zuVieleAnfragen } from '../lib/begrenzung.js';
import { mailSenden, anRollen } from '../lib/mail.js';
import { einmalLinkErzeugen } from './konto.js';
import { antragsregeln, istNeuerVerein } from '../lib/antragsregeln.js';

const FELDER = ['vorname', 'nachname', 'strasse', 'plz', 'ort', 'telefon_festnetz', 'telefon_handy', 'email', 'verein_id', 'verein_name_frei', 'zweck'];
const NEUER_VEREIN = 'neu'; // Auswahl „Neuer Verein“ in der Vereinsliste
const SPERRE = `datetime('now', '-5 minutes')`; // so lange keine weitere Mail an dieselbe Adresse
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------- Rauminformationen (nur angemeldet unter /raeume) ----------

export async function raeumeMitInfos(env) {
  return (await env.DB.prepare(
    `SELECT r.*, g.bezeichnung AS gebaeude_name FROM raum r JOIN gebaeude g ON g.id = r.gebaeude_id
      WHERE r.aktiv = 1 AND g.aktiv = 1 ORDER BY g.bezeichnung, r.bezeichnung`
  ).all()).results;
}

export function raumKarten(raeume) {
  if (!raeume.length) return html`<p class="leise">Die Räume werden zurzeit von der Gemeinde erfasst.</p>`;
  return html`<div class="raumliste">${raeume.map((r) => html`
    <section class="raum-info" aria-labelledby="raum-${r.id}">
      <h3 id="raum-${r.id}">${r.bezeichnung} <span class="leise">· ${r.gebaeude_name}</span></h3>
      <dl class="angaben">
        ${r.plaetze ? html`<dt>Plätze</dt><dd>${r.plaetze}</dd>` : ''}
        ${r.groesse_qm ? html`<dt>Größe</dt><dd>${String(r.groesse_qm).replace('.', ',')} m²</dd>` : ''}
        <dt>Nutzbar</dt><dd>${r.nutzung_von} bis ${r.nutzung_bis} Uhr</dd>
        <dt>Barrierefreiheit</dt><dd>${r.barrierefrei ? 'barrierefrei' : 'nicht barrierefrei'}${r.barrierefreiheit_details ? html`: ${r.barrierefreiheit_details}` : ''}</dd>
        ${r.ausstattung ? html`<dt>Ausstattung</dt><dd>${r.ausstattung}</dd>` : ''}
        ${r.besonderheiten ? html`<dt>Besonderheiten</dt><dd>${r.besonderheiten}</dd>` : ''}
      </dl>
    </section>`)}</div>`;
}

export async function raeumeSeite(request, env, sitzung) {
  return seite({ titel: 'Räume', person: sitzung?.person, aktiv: 'raeume', umgebung: env.UMGEBUNG, inhalt: html`
    <div class="karte"><h1>Räume</h1>
      <p class="leise">Alle Räume, die über diese Seite gebucht werden können, mit Angaben zur Barrierefreiheit.</p>
      ${raumKarten(await raeumeMitInfos(env))}</div>` });
}

// ---------- Formular ----------

async function vereine(env) {
  return (await env.DB.prepare('SELECT id, name FROM verein WHERE aktiv = 1 ORDER BY name').all()).results;
}

const gleicherName = (a, b) => a.trim().toLocaleLowerCase('de') === b.trim().toLocaleLowerCase('de');

async function formular(env, werte = {}, fehler = '', feldfehler = {}) {
  const [regeln, infos, liste, regel] = await Promise.all([
    einstellung(env, 'nutzungsregeln'), einstellung(env, 'rauminformationen'), vereine(env), antragsregeln(env)]);
  const feld = (name, label, typ = 'text', extra = {}) => html`
    <div class="feld"><label for="${name}">${label}${extra.pflicht || extra.ohneZusatz ? '' : html` <span class="leise">(freiwillig)</span>`}</label>
      ${extra.hilfe ? html`<span class="hilfe" id="${name}-hilfe">${extra.hilfe}</span>` : ''}
      <input id="${name}" name="${name}" type="${typ}" value="${werte[name] || ''}" ${extra.pflicht ? html`required aria-required="true"` : ''}
        ${extra.auto ? html`autocomplete="${extra.auto}"` : ''} ${feldfehler[name] ? html`aria-invalid="true" aria-describedby="${name}-fehler"` : (extra.hilfe ? html`aria-describedby="${name}-hilfe"` : '')}>
      ${feldfehler[name] ? html`<span class="fehlertext" id="${name}-fehler">${feldfehler[name]}</span>` : ''}
    </div>`;
  return html`
  <div class="karte">
    <h1>Zugang beantragen</h1>
    <p class="leise">${regel.vereinPflicht ? 'Vereine' : 'Vereine und Personen'} ${G.aus} können sich hier registrieren, um Räume zu buchen. ${regel.vereinPflicht ? 'Damit können Sie' : 'Vereine können damit'} auch Veranstaltungen an anderen Orten eintragen. Die Gemeinde prüft den Antrag. Nach der Zustimmung erhalten Sie Ihre Zugangskennung und legen selbst ein Passwort fest.</p>
    ${hinweis('fehler', fehler)}
    <form method="post" action="/registrieren" novalidate>
      <fieldset class="feld"><legend><h2>Ihre Angaben</h2></legend>
        <div class="raster">
          ${feld('vorname', 'Vorname', 'text', { pflicht: true, auto: 'given-name' })}
          ${feld('nachname', 'Nachname', 'text', { pflicht: true, auto: 'family-name' })}
        </div>
        ${feld('strasse', 'Straße und Hausnummer', 'text', { pflicht: true, auto: 'street-address' })}
        <div class="raster">
          ${feld('plz', 'Postleitzahl', 'text', { pflicht: true, auto: 'postal-code' })}
          ${feld('ort', 'Ort', 'text', { pflicht: true, auto: 'address-level2' })}
        </div>
        ${regel.telefonPflicht ? html`<p class="hilfe" id="telefon-hinweis">Bitte geben Sie mindestens eine Telefonnummer an, Festnetz oder Handy.</p>` : ''}
        <div class="raster">
          ${feld('telefon_festnetz', 'Telefon Festnetz', 'tel', { auto: 'tel', ohneZusatz: regel.telefonPflicht })}
          ${feld('telefon_handy', 'Telefon Handy', 'tel', { auto: 'tel', ohneZusatz: regel.telefonPflicht })}
        </div>
        ${feld('email', 'E-Mail-Adresse', 'email', { pflicht: true, auto: 'email', hilfe: 'An diese Adresse schicken wir einen Bestätigungslink und später Ihre Zugangsdaten.' })}
      </fieldset>
      <fieldset class="feld"><legend><h2>Verein und Veranstaltungsgrund</h2></legend>
        <div class="feld"><label for="verein_id">Für welchen Verein buchen Sie oder tragen Sie Veranstaltungen ein?</label>
          <select id="verein_id" name="verein_id" ${regel.vereinPflicht ? html`required` : ''} ${feldfehler.verein_id ? html`aria-invalid="true" aria-describedby="verein_id-fehler"` : ''}>
            <option value="">${regel.vereinPflicht ? 'Bitte wählen' : 'Kein Verein'}</option>
            ${liste.map((v) => html`<option value="${v.id}" ${String(werte.verein_id) === String(v.id) ? html`selected` : ''}>${v.name}</option>`)}
            ${regel.neuerVereinErlaubt ? html`<option value="${NEUER_VEREIN}" ${werte.verein_id === NEUER_VEREIN ? html`selected` : ''}>Neuer Verein (nicht gelistet)</option>` : ''}
          </select>
          ${feldfehler.verein_id ? html`<span class="fehlertext" id="verein_id-fehler">${feldfehler.verein_id}</span>` : ''}</div>
        ${regel.neuerVereinErlaubt ? html`<div data-neuer-verein>
          ${feld('verein_name_frei', 'Name des neuen Vereins', 'text', { ohneZusatz: true, hilfe: `Nur ausfüllen, wenn Ihr Verein nicht in der Liste steht. ${
            regel.neuerVereinNurBm ? `Über neue Vereine entscheidet ${G.bm.nominativ}.` : 'Neue Vereine werden mit der Zustimmung in die Liste aufgenommen.'}${
            regel.okrMail ? ` ${G.dv.Nominativ} bekommt dazu eine E-Mail mit dem Namen des Vereins, Ihrem Namen, Ihrer Telefonnummer, Ihrer E-Mail-Adresse und dem Veranstaltungsgrund.` : ''}` })}</div>` : ''}
        <div class="feld"><label for="zweck">Veranstaltungsgrund${regel.grundPflicht ? '' : html` <span class="leise">(freiwillig)</span>`}</label>
          <span class="hilfe" id="zweck-hilfe">Wofür möchten Sie die Räume nutzen oder was möchten Sie veranstalten? Zum Beispiel Vereinssitzung, Chorprobe oder Vortrag.</span>
          <textarea id="zweck" name="zweck" ${regel.grundPflicht ? html`required aria-required="true"` : ''} ${feldfehler.zweck ? html`aria-invalid="true" aria-describedby="zweck-fehler"` : html`aria-describedby="zweck-hilfe"`}>${werte.zweck || ''}</textarea>
          ${feldfehler.zweck ? html`<span class="fehlertext" id="zweck-fehler">${feldfehler.zweck}</span>` : ''}</div>
      </fieldset>

      <section class="regelkasten" aria-labelledby="h-infos">
        <h2 id="h-infos">Rauminformationen</h2>
        ${absaetze(infos)}
        <p class="leise">Größe, Ausstattung und Barrierefreiheit der einzelnen Räume sehen Sie nach der Freigabe Ihres Zugangs unter „Räume“.</p>
      </section>
      <section class="regelkasten" aria-labelledby="h-regeln">
        <h2 id="h-regeln">Nutzungsregeln</h2>
        ${absaetze(regeln)}
      </section>

      <fieldset class="feld"><legend class="nur-vorlesen">Zustimmung</legend>
        <label class="haken"><input type="checkbox" name="regeln" value="1" ${werte.regeln ? html`checked` : ''} required ${feldfehler.regeln ? html`aria-invalid="true" aria-describedby="regeln-fehler"` : ''}>
          <span>Ich habe die Rauminformationen zur Kenntnis genommen und stimme den Nutzungsregeln zu.</span></label>
        ${feldfehler.regeln ? html`<span class="fehlertext" id="regeln-fehler">${feldfehler.regeln}</span>` : ''}
        <label class="haken"><input type="checkbox" name="datenschutz" value="1" ${werte.datenschutz ? html`checked` : ''} required ${feldfehler.datenschutz ? html`aria-invalid="true" aria-describedby="datenschutz-fehler"` : ''}>
          <span>Ich habe die <a href="/datenschutz" target="_blank" rel="noopener">Datenschutzhinweise</a> gelesen und bin mit der Speicherung meiner Angaben für die Raumbuchung und das Eintragen von Veranstaltungen einverstanden.</span></label>
        ${feldfehler.datenschutz ? html`<span class="fehlertext" id="datenschutz-fehler">${feldfehler.datenschutz}</span>` : ''}
      </fieldset>
      <div class="honig" aria-hidden="true"><label for="webseite">Bitte leer lassen</label><input id="webseite" name="webseite" type="text" tabindex="-1" autocomplete="off"></div>
      <button class="knopf haupt" type="submit">Antrag absenden</button>
    </form>
  </div>`;
}

export async function registrierenSeite(request, env, sitzung) {
  return seite({ titel: 'Zugang beantragen', person: sitzung?.person, aktiv: 'registrieren', umgebung: env.UMGEBUNG, inhalt: await formular(env) });
}

// Bewusst für alle gleich, egal ob die Adresse neu oder schon bekannt ist
const fertigSeite = (env, sitzung, email, zusatz = '') => seite({ titel: 'Bitte schauen Sie in Ihr Postfach', person: sitzung?.person, umgebung: env.UMGEBUNG, inhalt: html`
  <div class="karte schmal"><h1>Bitte schauen Sie in Ihr Postfach</h1>
    <p>Vielen Dank. Wir haben eine E-Mail an ${email} geschickt.</p>
    <ul><li><strong>Neuer Antrag:</strong> Klicken Sie in der Mail auf „E-Mail-Adresse bestätigen“. Erst dann geht Ihr Antrag an die Gemeinde. Der Link gilt 48 Stunden.</li>
      <li><strong>Schon ein Konto oder ein Antrag vorhanden:</strong> Dann steht in der Mail, wie es weitergeht.</li></ul>
    <p class="leise">Keine Mail bekommen? Bitte sehen Sie auch im Spam-Ordner nach. Nach fünf Minuten können Sie es noch einmal versuchen.</p>
    ${zusatz}</div>` });

// Gibt es zur Adresse schon ein Konto oder einen Antrag bei der Gemeinde? Dann geht eine Mail an genau diese Adresse,
// höchstens alle fünf Minuten. Rückgabe true = bekannt, es wird kein neuer Antrag angelegt.
async function schonBekannt(env, request, email, ctx) {
  const person = await env.DB.prepare('SELECT * FROM person WHERE email = ?').bind(email).first();
  const antrag = person ? null : await env.DB.prepare(`SELECT * FROM registrierung WHERE email = ? AND status IN ('offen', 'angenommen') ORDER BY id DESC`).bind(email).first();
  const bekannt = person || antrag;
  if (!bekannt) return false;
  const frei = await env.DB.prepare(`UPDATE ${person ? 'person' : 'registrierung'} SET hinweis_am = datetime('now')
    WHERE id = ? AND (hinweis_am IS NULL OR hinweis_am <= ${SPERRE}) RETURNING id`).bind(bekannt.id).first();
  if (!frei) return true;
  const nachricht = { an: bekannt.email, person: bekannt };
  if (person?.status === 'eingeladen') {
    // Konto ist angelegt, aber noch ohne Passwort: Link zum Festlegen noch einmal schicken
    nachricht.art = 'erstes_passwort';
    nachricht.link = await einmalLinkErzeugen(env, request, person.id, 'erstes_passwort');
  } else {
    nachricht.art = 'registrierung_schon_bekannt';
    nachricht.fall = person?.status === 'aktiv' ? 'konto' : antrag?.status === 'offen' ? 'antrag' : 'gesperrt';
  }
  ctx.waitUntil(mailSenden(env, nachricht));
  return true;
}

export async function registrieren(request, env, sitzung, ctx) {
  const f = await request.formData();
  const w = Object.fromEntries(FELDER.map((k) => [k, String(f.get(k) || '').trim()]));
  w.regeln = f.get('regeln') === '1';
  w.datenschutz = f.get('datenschutz') === '1';
  if (String(f.get('webseite') || '')) return fertigSeite(env, sitzung, w.email); // Falle für Spam-Programme

  const [regel, liste] = await Promise.all([antragsregeln(env), vereine(env)]);
  const ff = {};
  const PFLICHT = { vorname: 'Ihren Vornamen', nachname: 'Ihren Nachnamen', strasse: 'Straße und Hausnummer', plz: 'die Postleitzahl', ort: 'den Ort' };
  for (const [k, t] of Object.entries(PFLICHT)) if (!w[k]) ff[k] = `Bitte geben Sie ${t} an.`;
  if (w.plz && !/^\d{5}$/.test(w.plz)) ff.plz = 'Die Postleitzahl hat fünf Ziffern.';
  if (!EMAIL.test(w.email)) ff.email = 'Bitte geben Sie eine gültige E-Mail-Adresse an.';
  if (regel.telefonPflicht && !w.telefon_festnetz && !w.telefon_handy) ff.telefon_festnetz = 'Bitte geben Sie mindestens eine Telefonnummer an, Festnetz oder Handy.';
  // Verein aus der Liste, neuer Verein oder (wenn erlaubt) keiner. Steht der eingetippte Name schon in der Liste, gilt dieser Verein.
  if (!w.verein_id && w.verein_name_frei) w.verein_id = NEUER_VEREIN;
  let verein = liste.find((v) => String(v.id) === w.verein_id);
  if (w.verein_id === NEUER_VEREIN && regel.neuerVereinErlaubt) {
    if (!w.verein_name_frei) ff.verein_name_frei = 'Bitte geben Sie den Namen Ihres Vereins an.';
    else verein = liste.find((v) => gleicherName(v.name, w.verein_name_frei));
  } else if (!verein && (w.verein_id || regel.vereinPflicht)) {
    ff.verein_id = regel.neuerVereinErlaubt ? 'Bitte wählen Sie Ihren Verein oder „Neuer Verein“.' : 'Bitte wählen Sie Ihren Verein aus der Liste.';
  }
  if (regel.grundPflicht && !w.zweck) ff.zweck = 'Bitte geben Sie den Veranstaltungsgrund an.';
  if (!w.regeln) ff.regeln = 'Ohne Zustimmung zu den Nutzungsregeln können wir kein Konto anlegen.';
  if (!w.datenschutz) ff.datenschutz = 'Ohne Einverständnis zum Datenschutz können wir kein Konto anlegen.';
  if (Object.values(w).some((v) => typeof v === 'string' && v.length > 2000)) ff.zweck = 'Eine Angabe ist zu lang.';
  if (Object.keys(ff).length) {
    return seite({ titel: 'Zugang beantragen', person: sitzung?.person, umgebung: env.UMGEBUNG, status: 400,
      inhalt: await formular(env, w, `Bitte prüfen Sie Ihre Angaben (${Object.keys(ff).length} ${Object.keys(ff).length === 1 ? 'Hinweis' : 'Hinweise'}).`, ff) });
  }

  if (!(await erlaubt(env, 'registrieren', absender(request)))) return zuVieleAnfragen(env, 'registrieren', sitzung);

  // Gibt es schon ein Konto oder einen laufenden Antrag mit dieser Adresse, legen wir keinen zweiten an.
  // Die Antwort ist absichtlich gleich, damit niemand ausprobieren kann, wer registriert ist.
  // Was los ist, steht nur in der Mail an diese Adresse.
  if (await schonBekannt(env, request, w.email, ctx)) return fertigSeite(env, sitzung, w.email);

  const token = zufall(32);
  const angaben = [w.vorname, w.nachname, w.strasse, w.plz, w.ort, w.telefon_festnetz, w.telefon_handy, w.email, verein?.id ?? null,
    verein ? '' : w.verein_name_frei, w.zweck, await sha256Hex(token)];
  // Noch nicht bestätigt: Die neuen Angaben ersetzen die alten und der Link kommt noch einmal, aber nicht öfter als alle fünf Minuten.
  const unbestaetigt = await env.DB.prepare(
    `SELECT id, erstellt_am > ${SPERRE} AS eben FROM registrierung WHERE email = ? AND status = 'email_offen' AND erstellt_am > datetime('now', '-48 hours') ORDER BY id DESC`
  ).bind(w.email).first();
  if (unbestaetigt?.eben) return fertigSeite(env, sitzung, w.email);
  const neu = unbestaetigt
    ? await env.DB.prepare(
      `UPDATE registrierung SET vorname = ?, nachname = ?, strasse = ?, plz = ?, ort = ?, telefon_festnetz = ?, telefon_handy = ?, email = ?, verein_id = ?,
         verein_name_frei = ?, zweck = ?, email_token_hash = ?, regeln_bestaetigt_am = datetime('now'), datenschutz_bestaetigt_am = datetime('now'),
         erstellt_am = datetime('now') WHERE id = ? RETURNING id`).bind(...angaben, unbestaetigt.id).first()
    : await env.DB.prepare(
      `INSERT INTO registrierung (vorname, nachname, strasse, plz, ort, telefon_festnetz, telefon_handy, email, verein_id, verein_name_frei, zweck,
         email_token_hash, regeln_bestaetigt_am, datenschutz_bestaetigt_am)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now')) RETURNING id`).bind(...angaben).first();
  await protokollieren(env, null, 'registrierung', neu.id, unbestaetigt ? 'Antrag vor der Bestätigung erneut gestellt' : 'Antrag gestellt (Regeln und Datenschutz bestätigt)');

  const link = `${new URL(request.url).origin}/registrieren/bestaetigen?token=${encodeURIComponent(token)}`;
  const verschickt = await mailSenden(env, { an: w.email, art: 'registrierung_bestaetigen', registrierung: w, link });
  const zusatz = !verschickt && env.UMGEBUNG === 'test'
    ? html`<p class="hinweis info">Testsystem: Mailversand noch nicht eingerichtet. Link: <a href="${link}">E-Mail-Adresse bestätigen</a></p>` : '';
  return fertigSeite(env, sitzung, w.email, zusatz);
}

export async function bestaetigen(request, env, sitzung) {
  const token = new URL(request.url).searchParams.get('token') || '';
  const r = token && await env.DB.prepare(
    `SELECT * FROM registrierung WHERE email_token_hash = ? AND status = 'email_offen' AND erstellt_am > datetime('now', '-48 hours')`
  ).bind(await sha256Hex(token)).first();
  if (!r) {
    return seite({ titel: 'Link ungültig', person: sitzung?.person, umgebung: env.UMGEBUNG, status: 410, inhalt: html`
      <div class="karte schmal"><h1>Link nicht mehr gültig</h1><p>Der Link ist abgelaufen oder wurde schon benutzt. Sie können den Antrag neu stellen.</p>
      <a class="knopf" href="/registrieren">Antrag neu stellen</a></div>` });
  }
  await env.DB.prepare(`UPDATE registrierung SET status = 'offen', email_bestaetigt_am = datetime('now'), email_token_hash = NULL WHERE id = ?`).bind(r.id).run();
  await protokollieren(env, null, 'registrierung', r.id, 'E-Mail-Adresse bestätigt');
  const regel = await antragsregeln(env);
  const neuerVerein = istNeuerVerein(r);
  const nurBm = neuerVerein && regel.neuerVereinNurBm;
  await anRollen(env, nurBm ? ['buergermeister'] : ['gebaeudemanager', 'buergermeister'], { art: 'registrierung_neu', registrierung: r, link: `${new URL(request.url).origin}/freigaben` });
  if (neuerVerein && regel.okrMail && await mailSenden(env, { an: regel.okrMail, art: 'registrierung_neuer_verein', registrierung: r })) {
    await protokollieren(env, null, 'registrierung', r.id, `${G.dv.name} über neuen Verein informiert`);
  }
  return seite({ titel: 'E-Mail bestätigt', person: sitzung?.person, umgebung: env.UMGEBUNG, inhalt: html`
    <div class="karte schmal">${hinweis('ok', 'Ihre E-Mail-Adresse ist bestätigt.')}
      <p>Ihr Antrag liegt jetzt ${nurBm ? '' : 'beim Gebäudemanagement und '}${G.bm.bei}. Sobald entschieden ist, bekommen Sie eine E-Mail. Bei Zustimmung enthält sie Ihre Zugangskennung und einen Link, mit dem Sie Ihr Passwort festlegen.</p></div>` });
}
