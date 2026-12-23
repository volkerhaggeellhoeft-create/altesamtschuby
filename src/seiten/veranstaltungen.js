/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Veranstaltungsübersicht (öffentlich) sowie Eintragen, Ändern und Entfernen von Veranstaltungen an anderen Orten.
import { G } from '../lib/gemeinde.js';
import { html, seite, hinweis, weiter, verboten, ungueltigesFormular, symbol } from '../lib/html.js';
import { protokollieren, csrfPruefen } from '../lib/anmeldung.js';
import { jetzt, istDatum, istUhrzeit, plusTage, datumLang, datumKurz, wochentagKurz, monatKurz, monatLang } from '../lib/zeit.js';
import { icsFuerTermin } from '../lib/kalender.js';
import { mailSenden } from '../lib/mail.js';
import { newsletterKasten } from './newsletter.js';
import { VORLAUF_TAGE, veranstaltungLaden, kommendeVeranstaltungen, darfBearbeiten } from '../lib/veranstaltungen.js';

const uhrzeit = (x) => `${x.beginn}${x.ende ? `–${x.ende}` : ''} Uhr`;

function weitereTage(tage) {
  if (!tage?.length) return '';
  const genannt = tage.slice(0, 2).map((d) => datumKurz(d).slice(0, 6)).join(' und ');
  const rest = tage.length - 2;
  return html`<span class="leise"><span class="serie-symbol" aria-hidden="true">↻</span> Regelmäßig, wieder am ${genannt}${rest > 0 ? ` und an ${rest} weiteren ${rest === 1 ? 'Tag' : 'Tagen'}` : ''}</span>`;
}

function eintrag(x) {
  return html`<li><a class="va" href="${x.link}">
    <span class="kalenderblatt" aria-hidden="true"><strong>${Number(x.datum.slice(8, 10))}</strong><span>${monatKurz(x.datum)}</span></span>
    <span class="va-text"><strong>${x.titel}</strong>
      <span><span aria-hidden="true">${wochentagKurz(x.datum)}, </span><span class="nur-vorlesen">${datumLang(x.datum)}, </span>${uhrzeit(x)}</span>
      ${x.verein_name ? html`<span class="leise">${x.verein_name}</span>` : ''}${weitereTage(x.weitere)}</span>
    <span class="va-ort">${symbol('ort')}<span><b>${x.ort}</b>${x.ort_zusatz ? html`<span class="leise">${x.ort_zusatz}</span>` : ''}</span></span></a></li>`;
}

export async function uebersichtSeite(request, env, sitzung) {
  const person = sitzung?.person || null;
  const url = new URL(request.url);
  const alle = await kommendeVeranstaltungen(env);
  // Zur Auswahl steht nur, wozu es auch Veranstaltungen gibt
  const auswahl = (paare) => [...new Map(paare)].sort((a, b) => a[1].localeCompare(b[1], 'de'));
  const vereine = auswahl(alle.filter((x) => x.verein_id).map((x) => [String(x.verein_id), x.verein_name]));
  const orte = auswahl(alle.filter((x) => x.gebaeude_id).map((x) => [String(x.gebaeude_id), x.ort]));
  if (alle.some((x) => !x.gebaeude_id)) orte.push(['andere', 'Andere Orte']);
  const gueltig = (name, liste) => (liste.some(([k]) => k === url.searchParams.get(name)) ? url.searchParams.get(name) : '');
  const verein = gueltig('veranstalter', vereine);
  const ort = gueltig('ort', orte);
  const liste = alle.filter((x) => (!verein || String(x.verein_id) === verein)
    && (!ort || (ort === 'andere' ? !x.gebaeude_id : String(x.gebaeude_id) === ort)));
  const monate = [...new Set(liste.map((x) => x.datum.slice(0, 7)))];
  const feld = (id, label, alleText, optionen, gewaehlt) => html`<div class="wahlfeld"><label for="${id}">${label}</label>
    <select id="${id}" name="${id}" autocomplete="off"><option value="">${alleText}</option>${optionen.map(([k, t]) => html`<option value="${k}" ${k === gewaehlt ? html`selected` : ''}>${t}</option>`)}</select></div>`;
  return seite({ titel: 'Veranstaltungen', person, aktiv: 'veranstaltungen', umgebung: env.UMGEBUNG, inhalt: html`
    <div class="va-kopf"><div><h1>Veranstaltungen ${G.in}</h1>
      <p>Was Vereine, Kirche und Gemeinde anbieten, ${G.im} und an allen anderen Orten.</p></div>
      ${person?.darf('veranstaltung.eintragen') ? html`<a class="knopf haupt" href="/veranstaltungen/neu">Veranstaltung eintragen</a>` : ''}</div>
    ${hinweis('ok', url.searchParams.get('ok'))}
    ${alle.length ? html`<div class="steuerung"><form method="get" action="/veranstaltungen" class="auswahl" data-auswahl>
      ${feld('veranstalter', 'Veranstalter', 'Alle Veranstalter', vereine, verein)}
      ${feld('ort', 'Ort', 'Alle Orte', orte, ort)}
      <button class="knopf nur-ohne-js" type="submit">Anzeigen</button>
      <span class="nur-vorlesen" role="status"></span></form></div>` : ''}
    <div data-ansicht="veranstaltungen">
    ${monate.map((m) => html`<section aria-labelledby="m-${m}"><h2 class="va-monat" id="m-${m}">${monatLang(m)}</h2>
      <ul class="va-liste">${liste.filter((x) => x.datum.startsWith(m)).map(eintrag)}</ul></section>`)}
    ${liste.length ? '' : html`<p class="karte">${alle.length ? 'Zu dieser Auswahl stehen keine Veranstaltungen an.' : 'Zurzeit sind keine Veranstaltungen eingetragen.'}</p>`}
    </div>
    ${newsletterKasten()}` });
}

// ---------- Einzelne Veranstaltung ----------

const aktive = async (env, idText) => {
  const x = await veranstaltungLaden(env, Number(idText));
  return x?.status === 'aktiv' ? x : null;
};

export async function detailSeite(request, env, sitzung, idText, nichtGefunden) {
  const x = await aktive(env, idText);
  if (!x) return nichtGefunden();
  const person = sitzung?.person;
  const bearbeitbar = darfBearbeiten(x, person) && x.datum >= jetzt().datum;
  return seite({ titel: x.titel, person, aktiv: 'veranstaltungen', umgebung: env.UMGEBUNG, inhalt: html`
    <div class="karte schmal-breit">
      <p><a href="/veranstaltungen">‹ Zurück zu den Veranstaltungen</a></p>
      <h1>${x.titel}</h1>
      ${hinweis('ok', new URL(request.url).searchParams.get('ok'))}
      <dl class="angaben">
        <dt>Datum</dt><dd>${datumLang(x.datum)}</dd>
        <dt>Uhrzeit</dt><dd>${x.ende ? `${x.beginn} bis ${x.ende} Uhr` : `ab ${x.beginn} Uhr`}</dd>
        <dt>Ort</dt><dd>${x.ort}${x.ort_zusatz ? `, ${x.ort_zusatz}` : ''}</dd>
        <dt>Veranstalter</dt><dd>${x.verein_name}</dd>
        ${x.beschreibung ? html`<dt>Beschreibung</dt><dd class="mehrzeilig">${x.beschreibung}</dd>` : ''}
      </dl>
      <div class="zeile">
        <a class="knopf" href="/veranstaltung/${x.id}/kalender.ics">In meinen Kalender übernehmen (.ics)</a>
        ${bearbeitbar ? html`<a class="knopf" href="/veranstaltung/${x.id}/aendern">Ändern</a>
          <a class="knopf" href="/veranstaltung/${x.id}/entfernen">Entfernen</a>` : ''}
      </div>
    </div>` });
}

export async function kalenderDatei(request, env, idText, nichtGefunden) {
  const x = await aktive(env, idText);
  if (!x) return nichtGefunden();
  const ics = icsFuerTermin({ t: { ...x, raum_name: x.ort }, g: { strasse: x.ort_zusatz }, art: 'veranstaltung', titel: x.titel, host: new URL(request.url).hostname,
    beschreibung: [x.verein_name, x.beschreibung].filter(Boolean).join('\n'), url: new URL(`/veranstaltung/${x.id}`, request.url).href });
  return new Response(ics, { headers: {
    'Content-Type': 'text/calendar; charset=utf-8',
    'Content-Disposition': `attachment; filename="veranstaltung-${x.id}.ics"`,
    'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store',
  } });
}

// ---------- Eintragen und Ändern ----------

// Vereine, für die diese Person eintragen darf: der eigene, bei Gebäudemanager und Bürgermeisterin alle
async function erlaubteVereine(env, person) {
  return person.darf('veranstaltung.verwalten')
    ? (await env.DB.prepare('SELECT id, name FROM verein WHERE aktiv = 1 ORDER BY name').all()).results
    : (await env.DB.prepare('SELECT id, name FROM verein WHERE aktiv = 1 AND id = ?').bind(person.verein_id ?? 0).all()).results;
}

function formular(sitzung, vereine, w, { ziel, neu, fehler = '', ff = {} }) {
  const feld = (name, label, typ, { frei = false, hilfe = '', max = 0 } = {}) => {
    const beschrieben = [hilfe && `${name}-hilfe`, ff[name] && `${name}-fehler`].filter(Boolean).join(' ');
    return html`<div class="feld"><label for="${name}">${label}${frei ? html` <span class="leise">(freiwillig)</span>` : ''}</label>
      <input id="${name}" name="${name}" type="${typ}" value="${w[name] || ''}" ${frei ? '' : html`required`} ${max ? html`maxlength="${max}"` : ''}
        ${typ === 'date' ? html`min="${jetzt().datum}"` : ''} ${ff[name] ? html`aria-invalid="true"` : ''} ${beschrieben ? html`aria-describedby="${beschrieben}"` : ''}>
      ${hilfe ? html`<span class="hilfe" id="${name}-hilfe">${hilfe}</span>` : ''}
      ${ff[name] ? html`<span class="fehlertext" id="${name}-fehler">${ff[name]}</span>` : ''}</div>`;
  };
  return html`<div class="karte schmal-breit">
    <h1>${neu ? 'Veranstaltung eintragen' : 'Veranstaltung ändern'}</h1>
    <p class="leise">Für Termine außerhalb der Gemeinderäume. Einen Raum ${G.im} buchen Sie weiter über <a href="/buchen">„Raum anfragen“</a>; öffentliche Raumtermine erscheinen nach der Freigabe von selbst in der Übersicht.</p>
    ${hinweis('fehler', fehler)}
    <form method="post" action="${ziel}" novalidate>
      <input type="hidden" name="csrf" value="${sitzung.csrf}">
      <fieldset class="feld"><legend><h2>Was findet statt?</h2></legend>
        ${feld('titel', 'Titel der Veranstaltung', 'text', { max: 120 })}
        <div class="feld"><label for="verein_id">Verein</label>
          <select id="verein_id" name="verein_id" required ${ff.verein_id ? html`aria-invalid="true" aria-describedby="verein_id-fehler"` : ''}>
            ${vereine.length > 1 ? html`<option value="">Bitte wählen</option>` : ''}
            ${vereine.map((v) => html`<option value="${v.id}" ${String(v.id) === String(w.verein_id) ? html`selected` : ''}>${v.name}</option>`)}</select>
          ${ff.verein_id ? html`<span class="fehlertext" id="verein_id-fehler">${ff.verein_id}</span>` : ''}</div>
      </fieldset>
      <fieldset class="feld"><legend><h2>Wann?</h2></legend>
        <div class="raster drei">${feld('datum', 'Datum', 'date')}${feld('beginn', 'Beginn', 'time')}${feld('ende', 'Ende', 'time', { frei: true })}</div>
        <p class="hilfe">Dauert die Veranstaltung bis nach Mitternacht, lassen Sie das Ende bitte frei.</p>
      </fieldset>
      <fieldset class="feld"><legend><h2>Wo?</h2></legend>
        ${feld('ort', 'Ort', 'text', { max: 120, hilfe: 'Zum Beispiel Sporthalle, Kirche oder Dorfplatz' })}
        ${feld('ort_zusatz', 'Straße oder Treffpunkt', 'text', { frei: true, max: 160 })}
      </fieldset>
      <div class="feld"><label for="beschreibung">Beschreibung <span class="leise">(freiwillig)</span></label>
        <textarea id="beschreibung" name="beschreibung" maxlength="2000">${w.beschreibung || ''}</textarea></div>
      <p class="hilfe">${neu ? 'Die Veranstaltung ist sofort für alle sichtbar.' : 'Die Änderung ist sofort für alle sichtbar.'}</p>
      <div class="zeile"><button class="knopf haupt" type="submit">${neu ? 'Veranstaltung eintragen' : 'Änderung speichern'}</button>
        <a class="knopf" href="${neu ? '/veranstaltungen' : ziel.replace('/aendern', '')}">Abbrechen</a></div>
    </form></div>`;
}

const zeigen = (env, sitzung, titel, inhalt, status = 200) => seite({ titel, person: sitzung.person, aktiv: 'veranstaltungen', umgebung: env.UMGEBUNG, status, inhalt });

const ohneVerein = (env, sitzung) => zeigen(env, sitzung, 'Veranstaltung eintragen', html`<div class="karte schmal"><h1>Noch kein Verein hinterlegt</h1>
  <p>Veranstaltungen tragen Vereine ein. Ihrem Konto ist noch kein aktiver Verein zugeordnet. Bitte wenden Sie sich an die Gemeinde, damit der Verein ergänzt wird.</p>
  <a class="knopf" href="/veranstaltungen">Zu den Veranstaltungen</a></div>`);

function lesen(f, vereine) {
  const s = (k) => String(f.get(k) || '').trim();
  const w = Object.fromEntries(['titel', 'verein_id', 'datum', 'beginn', 'ende', 'ort', 'ort_zusatz', 'beschreibung'].map((k) => [k, s(k)]));
  const heute = jetzt();
  const ff = {};
  if (!w.titel) ff.titel = 'Bitte geben Sie einen Titel an.';
  else if (w.titel.length > 120) ff.titel = 'Der Titel darf höchstens 120 Zeichen haben.';
  if (!vereine.some((v) => String(v.id) === w.verein_id)) ff.verein_id = 'Bitte wählen Sie einen Verein.';
  if (!istDatum(w.datum)) ff.datum = 'Bitte geben Sie ein gültiges Datum an.';
  else if (w.datum < heute.datum) ff.datum = 'Das Datum liegt in der Vergangenheit.';
  else if (w.datum > plusTage(heute.datum, VORLAUF_TAGE)) ff.datum = 'Das Datum liegt zu weit in der Zukunft (höchstens 18 Monate).';
  if (!istUhrzeit(w.beginn)) ff.beginn = 'Bitte geben Sie die Uhrzeit für den Beginn an.';
  if (w.ende && !istUhrzeit(w.ende)) ff.ende = 'Bitte geben Sie eine gültige Uhrzeit an.';
  else if (w.ende && !ff.beginn && w.ende <= w.beginn) ff.ende = 'Das Ende muss nach dem Beginn liegen.';
  if (!w.ort) ff.ort = 'Bitte geben Sie den Ort an.';
  else if (w.ort.length > 120) ff.ort = 'Der Ort darf höchstens 120 Zeichen haben.';
  if (w.ort_zusatz.length > 160) ff.ort_zusatz = 'Bitte höchstens 160 Zeichen.';
  w.beschreibung = w.beschreibung.slice(0, 2000);
  return { w, ff };
}

export async function neu(request, env, sitzung) {
  const p = sitzung.person;
  if (!p.darf('veranstaltung.eintragen')) return verboten(env, sitzung);
  const vereine = await erlaubteVereine(env, p);
  if (!vereine.length) return ohneVerein(env, sitzung);
  const form = (w, extra = {}) => formular(sitzung, vereine, w, { ziel: '/veranstaltungen/neu', neu: true, ...extra });
  if (request.method !== 'POST') return zeigen(env, sitzung, 'Veranstaltung eintragen', form({ verein_id: p.verein_id }));
  const f = await request.formData();
  if (!csrfPruefen(f, sitzung)) return ungueltigesFormular(env, sitzung);
  const { w, ff } = lesen(f, vereine);
  if (Object.keys(ff).length) return zeigen(env, sitzung, 'Veranstaltung eintragen', form(w, { fehler: 'Bitte prüfen Sie Ihre Angaben.', ff }), 400);
  const { id } = await env.DB.prepare(`INSERT INTO veranstaltung (titel, beschreibung, datum, beginn, ende, ort, ort_zusatz, verein_id, person_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`)
    .bind(w.titel, w.beschreibung, w.datum, w.beginn, w.ende, w.ort, w.ort_zusatz, Number(w.verein_id), p.id).first();
  await protokollieren(env, p.id, 'veranstaltung', id, 'eingetragen', null, w);
  return weiter(`/veranstaltung/${id}?ok=${encodeURIComponent('Die Veranstaltung ist eingetragen und für alle sichtbar.')}`);
}

export async function aendern(request, env, sitzung, idText, nichtGefunden) {
  const x = await aktive(env, idText);
  if (!x || x.datum < jetzt().datum) return nichtGefunden();
  if (!darfBearbeiten(x, sitzung.person)) return verboten(env, sitzung);
  const vereine = await erlaubteVereine(env, sitzung.person);
  // Ein inzwischen deaktivierter Verein bleibt bei bestehenden Einträgen wählbar
  if (!vereine.some((v) => v.id === x.verein_id)) vereine.push({ id: x.verein_id, name: x.verein_name });
  const form = (w, extra = {}) => formular(sitzung, vereine, w, { ziel: `/veranstaltung/${x.id}/aendern`, neu: false, ...extra });
  if (request.method !== 'POST') return zeigen(env, sitzung, 'Veranstaltung ändern', form(x));
  const f = await request.formData();
  if (!csrfPruefen(f, sitzung)) return ungueltigesFormular(env, sitzung);
  const { w, ff } = lesen(f, vereine);
  if (Object.keys(ff).length) return zeigen(env, sitzung, 'Veranstaltung ändern', form(w, { fehler: 'Bitte prüfen Sie Ihre Angaben.', ff }), 400);
  await env.DB.prepare(`UPDATE veranstaltung SET titel = ?, beschreibung = ?, datum = ?, beginn = ?, ende = ?, ort = ?, ort_zusatz = ?, verein_id = ?,
      ics_sequenz = ics_sequenz + 1, geaendert_am = datetime('now') WHERE id = ?`)
    .bind(w.titel, w.beschreibung, w.datum, w.beginn, w.ende, w.ort, w.ort_zusatz, Number(w.verein_id), x.id).run();
  const alt = Object.fromEntries(Object.keys(w).map((k) => [k, x[k]]));
  await protokollieren(env, sitzung.person.id, 'veranstaltung', x.id, 'geändert', alt, w);
  return weiter(`/veranstaltung/${x.id}?ok=${encodeURIComponent('Die Änderung ist gespeichert.')}`);
}

// ---------- Entfernen ----------

export async function entfernen(request, env, sitzung, idText, nichtGefunden) {
  const x = await aktive(env, idText);
  if (!x || x.datum < jetzt().datum) return nichtGefunden();
  const p = sitzung.person;
  if (!darfBearbeiten(x, p)) return verboten(env, sitzung);
  // Entfernt die Gemeinde den Eintrag eines Vereins, braucht es eine Begründung; sie geht per Mail an die Person, die eingetragen hat.
  const fremd = x.person_id !== p.id && x.verein_id !== p.verein_id;
  const form = (fehler = '') => html`<div class="karte schmal-breit"><h1>Veranstaltung entfernen</h1>
    <p><strong>${x.titel}</strong><br>${datumLang(x.datum)}, ${uhrzeit(x)}<br>${x.ort} · ${x.verein_name}</p>
    <p>Die Veranstaltung verschwindet sofort aus der Übersicht.</p>
    <form method="post" action="/veranstaltung/${x.id}/entfernen" novalidate><input type="hidden" name="csrf" value="${sitzung.csrf}">
      ${fremd ? html`<div class="feld"><label for="grund">Begründung</label>
        <span class="hilfe" id="grund-hilfe">Wird der Person mitgeteilt, die den Termin eingetragen hat.</span>
        <textarea id="grund" name="grund" class="kurz" maxlength="500" required aria-describedby="grund-hilfe${fehler ? ' grund-fehler' : ''}" ${fehler ? html`aria-invalid="true"` : ''}></textarea>
        ${fehler ? html`<span class="fehlertext" id="grund-fehler">${fehler}</span>` : ''}</div>` : ''}
      <div class="zeile"><button class="knopf haupt" type="submit">Veranstaltung entfernen</button><a class="knopf" href="/veranstaltung/${x.id}">Abbrechen</a></div>
    </form></div>`;
  if (request.method !== 'POST') return zeigen(env, sitzung, 'Veranstaltung entfernen', form());
  const f = await request.formData();
  if (!csrfPruefen(f, sitzung)) return ungueltigesFormular(env, sitzung);
  const grund = fremd ? String(f.get('grund') || '').trim().slice(0, 500) : '';
  if (fremd && !grund) return zeigen(env, sitzung, 'Veranstaltung entfernen', form('Bitte geben Sie eine Begründung an.'), 400);
  await env.DB.prepare(`UPDATE veranstaltung SET status = 'entfernt', entfernt_grund = ?, geaendert_am = datetime('now') WHERE id = ?`).bind(grund, x.id).run();
  await protokollieren(env, p.id, 'veranstaltung', x.id, 'entfernt', null, grund ? { grund } : null);
  if (fremd) {
    const person = await env.DB.prepare('SELECT vorname, nachname, email FROM person WHERE id = ?').bind(x.person_id).first();
    await mailSenden(env, { an: person.email, art: 'veranstaltung_entfernt', person, veranstaltung: x, grund });
  }
  return weiter(`/veranstaltungen?ok=${encodeURIComponent(`Die Veranstaltung „${x.titel}“ ist entfernt.`)}`);
}
