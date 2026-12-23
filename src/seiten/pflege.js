/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Pflegetool: Erfassungsmodule für Gebäude, Räume, Vereine, Ansprechpersonen, Personen und Kontakte,
// dazu Einstellungen und Änderungsprotokoll. Nur mit dem jeweiligen Recht erreichbar.
import { G, GEMEINDE_FELDER, GEMEINDE_SCHLUESSEL, gemeindeLaden, gemeindePruefen } from '../lib/gemeinde.js';
import { html, roh, seite, hinweis, weiter, verboten, ungueltigesFormular } from '../lib/html.js';
import { protokollieren, csrfPruefen } from '../lib/anmeldung.js';
import { kennungErzeugen, einmalLinkErzeugen } from './konto.js';
import { mailSenden } from '../lib/mail.js';
import { REGEL_SCHLUESSEL, REGEL_MAIL } from '../lib/antragsregeln.js';

// ---------- Auswahllisten ----------

const gebaeudeListe = async (env) =>
  (await env.DB.prepare('SELECT id AS wert, bezeichnung AS text FROM gebaeude WHERE aktiv = 1 ORDER BY bezeichnung').all()).results;
const vereinsListe = async (env) =>
  (await env.DB.prepare('SELECT id AS wert, name AS text FROM verein WHERE aktiv = 1 ORDER BY name').all()).results;

const ADRESSE = [
  { name: 'strasse', label: 'Straße und Hausnummer' },
  { name: 'plz', label: 'PLZ', typ: 'text', muster: '^[0-9]{5}$', musterText: 'fünf Ziffern' },
  { name: 'ort', label: 'Ort' },
];

// ---------- Module ----------

export const MODULE = {
  gebaeude: {
    tabelle: 'gebaeude', titel: 'Gebäude', einzahl: 'Gebäude', recht: 'pflege.gebaeude', ordnung: 'bezeichnung',
    beschreibung: 'Gebäude der Gemeinde mit ihren Räumen',
    felder: [{ name: 'bezeichnung', label: 'Bezeichnung', pflicht: true }, ...ADRESSE,
      { name: 'beschreibung', label: 'Beschreibung', typ: 'textarea' }],
    spalten: [['bezeichnung', 'Bezeichnung'], ['ort', 'Ort']],
  },
  raeume: {
    tabelle: 'raum', titel: 'Räume', einzahl: 'Raum', recht: 'pflege.raeume', ordnung: 'g.bezeichnung, t.bezeichnung',
    beschreibung: 'Plätze, Ausstattung, Barrierefreiheit, Besonderheiten',
    liste: 'SELECT t.*, g.bezeichnung AS gebaeude FROM raum t JOIN gebaeude g ON g.id = t.gebaeude_id',
    felder: [
      { name: 'gebaeude_id', label: 'Gebäude', typ: 'auswahl', pflicht: true, optionen: gebaeudeListe },
      { name: 'bezeichnung', label: 'Bezeichnung', pflicht: true },
      { name: 'plaetze', label: 'Plätze', typ: 'zahl', hilfe: 'Größte Zahl an Personen' },
      { name: 'groesse_qm', label: 'Größe in m²', typ: 'zahl', schritt: '0.1' },
      { name: 'nutzung_von', label: 'Nutzbar von', typ: 'uhrzeit', pflicht: true, standard: '08:00' },
      { name: 'nutzung_bis', label: 'Nutzbar bis', typ: 'uhrzeit', pflicht: true, standard: '22:00' },
      { name: 'ausstattung', label: 'Ausstattung', typ: 'textarea', hilfe: 'z. B. Beamer, Küche, Bühne, Tische und Stühle' },
      { name: 'barrierefrei', label: 'Raum ist barrierefrei erreichbar', typ: 'haken' },
      { name: 'barrierefreiheit_details', label: 'Barrierefreiheit im Einzelnen', typ: 'textarea', hilfe: 'z. B. Rampe, Aufzug, rollstuhlgerechtes WC, Induktionsschleife' },
      { name: 'besonderheiten', label: 'Raumbesonderheiten', typ: 'textarea', hilfe: 'Was Bucher wissen müssen, z. B. Lautstärke, Schlüssel, Reinigung' },
    ],
    spalten: [['gebaeude', 'Gebäude'], ['bezeichnung', 'Raum'], ['plaetze', 'Plätze'], ['barrierefrei', 'Barrierefrei', (v) => (v ? 'ja' : 'nein')]],
    pruefen: (w) => (w.nutzung_von && w.nutzung_bis && w.nutzung_von >= w.nutzung_bis ? '„Nutzbar bis“ muss nach „Nutzbar von“ liegen.' : null),
  },
  material: {
    tabelle: 'material', titel: 'Zusatzmaterial', einzahl: 'Material', recht: 'pflege.raeume', ordnung: 'g.bezeichnung, t.bezeichnung',
    beschreibung: 'Beamer, Mikrofonanlage, Geschirr, Stehtische … mit Stückzahl',
    liste: 'SELECT t.*, g.bezeichnung AS gebaeude FROM material t JOIN gebaeude g ON g.id = t.gebaeude_id',
    felder: [
      { name: 'gebaeude_id', label: 'Gebäude', typ: 'auswahl', pflicht: true, optionen: gebaeudeListe },
      { name: 'bezeichnung', label: 'Bezeichnung', pflicht: true, hilfe: 'z. B. Beamer, Geschirr für 50 Personen, Stehtisch' },
      { name: 'anzahl', label: 'Stückzahl', typ: 'zahl', pflicht: true, standard: '1', hilfe: 'So viele können gleichzeitig verliehen werden' },
      { name: 'beschreibung', label: 'Beschreibung', typ: 'textarea', hilfe: 'Was Bucher wissen müssen, z. B. Anschlüsse oder Abholung' },
    ],
    spalten: [['gebaeude', 'Gebäude'], ['bezeichnung', 'Material'], ['anzahl', 'Stückzahl']],
    pruefen: (w) => (w.anzahl != null && !(Number.isInteger(Number(w.anzahl)) && Number(w.anzahl) >= 1) ? 'Die Stückzahl muss eine ganze Zahl ab 1 sein.' : null),
  },
  vereine: {
    tabelle: 'verein', titel: 'Vereine', einzahl: 'Verein', recht: 'pflege.vereine', ordnung: 'name',
    get beschreibung() { return `Vereine ${G.aus} mit Ansprechpersonen`; },
    felder: [{ name: 'name', label: 'Name', pflicht: true }, ...ADRESSE,
      { name: 'telefon', label: 'Telefon', typ: 'telefon' }, { name: 'email', label: 'E-Mail', typ: 'email' },
      { name: 'website', label: 'Webseite' }],
    spalten: [['name', 'Name'], ['ansprechpersonen', 'Ansprechpersonen']],
    liste: `SELECT t.*, (SELECT group_concat(a.name, ', ') FROM verein_ansprechpartner a WHERE a.verein_id = t.id AND a.aktiv = 1) AS ansprechpersonen FROM verein t`,
    zusatzLink: (z) => html`<a href="/pflege/ansprechpersonen?verein=${z.id}">Ansprechpersonen</a>`,
  },
  ansprechpersonen: {
    tabelle: 'verein_ansprechpartner', titel: 'Ansprechpersonen der Vereine', einzahl: 'Ansprechperson', recht: 'pflege.vereine', ordnung: 'v.name, t.name',
    beschreibung: 'Kontakte der Vereine (ohne eigenen Zugang)', versteckt: true,
    liste: 'SELECT t.*, v.name AS verein FROM verein_ansprechpartner t JOIN verein v ON v.id = t.verein_id',
    filter: { param: 'verein', spalte: 't.verein_id' },
    felder: [
      { name: 'verein_id', label: 'Verein', typ: 'auswahl', pflicht: true, optionen: vereinsListe },
      { name: 'name', label: 'Name', pflicht: true }, { name: 'funktion', label: 'Funktion' },
      { name: 'telefon', label: 'Telefon', typ: 'telefon' }, { name: 'email', label: 'E-Mail', typ: 'email' },
    ],
    spalten: [['verein', 'Verein'], ['name', 'Name'], ['funktion', 'Funktion'], ['telefon', 'Telefon']],
  },
  kontakte: {
    tabelle: 'kontakt', titel: 'Kontakte (Catering)', einzahl: 'Kontakt', recht: 'pflege.kontakte', ordnung: 't.art, t.name',
    beschreibung: 'Catering-Anbieter und weitere Kontakte ohne Zugang',
    liste: `SELECT t.*, COALESCE(g.bezeichnung, 'alle Gebäude') AS gebaeude FROM kontakt t LEFT JOIN gebaeude g ON g.id = t.gebaeude_id`,
    felder: [
      { name: 'art', label: 'Art', typ: 'auswahl', pflicht: true, optionen: async () => [{ wert: 'catering', text: 'Catering' }, { wert: 'sonstiges', text: 'Sonstiges' }] },
      { name: 'name', label: 'Ansprechperson', pflicht: true }, { name: 'firma', label: 'Firma' }, ...ADRESSE,
      { name: 'telefon', label: 'Telefon', typ: 'telefon' }, { name: 'email', label: 'E-Mail', typ: 'email', pflicht: true, hilfe: 'An diese Adresse gehen Catering-Anfragen' },
      { name: 'gebaeude_id', label: 'Gilt für Gebäude', typ: 'auswahl', leer: 'alle Gebäude', optionen: gebaeudeListe },
    ],
    spalten: [['art', 'Art', (v) => (v === 'catering' ? 'Catering' : 'Sonstiges')], ['name', 'Name'], ['firma', 'Firma'], ['email', 'E-Mail'], ['gebaeude', 'Gebäude']],
  },
};

const rollenAuswahl = () => [
  ['administrator', 'Administrator'], ['gebaeudemanager', 'Gebäudemanager'], ['buergermeister', G.bm.titel], ['bucher', 'Bucher'],
];

const PERSON_FELDER = [
  { name: 'vorname', label: 'Vorname', pflicht: true }, { name: 'nachname', label: 'Nachname', pflicht: true },
  ...ADRESSE,
  { name: 'telefon_festnetz', label: 'Telefon Festnetz', typ: 'telefon' }, { name: 'telefon_handy', label: 'Telefon Handy', typ: 'telefon' },
  { name: 'email', label: 'E-Mail', typ: 'email', pflicht: true },
  { name: 'verein_id', label: 'Verein', typ: 'auswahl', leer: 'kein Verein', optionen: vereinsListe },
];

// ---------- Formular-Bausteine ----------

async function feldHtml(env, f, wert, fehler) {
  const id = `f-${f.name}`;
  const pf = f.pflicht ? roh(' required') : '';
  const besch = f.hilfe ? roh(` aria-describedby="${id}-hilfe"`) : '';
  const hilfe = f.hilfe ? html`<span class="hilfe" id="${id}-hilfe">${f.hilfe}</span>` : '';
  const fehlerText = fehler ? html`<span class="hilfe fehlertext" id="${id}-fehler">${fehler}</span>` : '';
  const ungueltig = fehler ? roh(' aria-invalid="true"') : '';
  const v = wert ?? f.standard ?? '';
  switch (f.typ) {
    case 'textarea':
      return html`<div class="feld"><label for="${id}">${f.label}</label><textarea id="${id}" name="${f.name}"${pf}${besch}${ungueltig}>${v}</textarea>${hilfe}${fehlerText}</div>`;
    case 'haken':
      return html`<div class="feld"><label class="haken"><input type="checkbox" name="${f.name}" value="1" ${v == 1 ? roh('checked') : ''}> ${f.label}</label>${hilfe}</div>`;
    case 'auswahl': {
      const opt = await f.optionen(env);
      return html`<div class="feld"><label for="${id}">${f.label}</label><select id="${id}" name="${f.name}"${pf}${besch}${ungueltig}>
        ${f.leer || !f.pflicht ? html`<option value="">${f.leer || 'bitte wählen'}</option>` : html`<option value="">bitte wählen</option>`}
        ${opt.map((o) => html`<option value="${o.wert}" ${String(o.wert) === String(v) ? roh('selected') : ''}>${o.text}</option>`)}
      </select>${hilfe}${fehlerText}</div>`;
    }
    default: {
      const typ = { zahl: 'number', uhrzeit: 'time', email: 'email', telefon: 'tel' }[f.typ] || 'text';
      const extra = roh([
        f.schritt ? `step="${f.schritt}"` : '', f.typ === 'zahl' ? 'min="0"' : '',
        f.muster ? `pattern="${f.muster}"` : '', f.typ === 'email' ? 'autocomplete="off"' : '',
      ].join(' '));
      return html`<div class="feld"><label for="${id}">${f.label}</label><input id="${id}" name="${f.name}" type="${typ}" value="${v}" ${extra}${pf}${besch}${ungueltig}>${hilfe}${fehlerText}</div>`;
    }
  }
}

// Liest und prüft die Formularwerte. Gibt { werte, fehler } zurück.
function werteLesen(felder, form) {
  const werte = {}, fehler = {};
  for (const f of felder) {
    let v = form.get(f.name);
    v = v === null ? '' : String(v).trim();
    if (f.typ === 'haken') { werte[f.name] = v === '1' ? 1 : 0; continue; }
    if (f.pflicht && v === '') { fehler[f.name] = 'Bitte ausfüllen.'; }
    if (v !== '' && f.typ === 'zahl' && !(Number(v) >= 0)) fehler[f.name] = 'Bitte eine Zahl ab 0 eingeben.';
    if (v !== '' && f.typ === 'uhrzeit' && !/^[0-2]\d:[0-5]\d$/.test(v)) fehler[f.name] = 'Bitte eine Uhrzeit wie 08:00 eingeben.';
    if (v !== '' && f.typ === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) fehler[f.name] = 'Bitte eine gültige E-Mail-Adresse eingeben.';
    if (v !== '' && f.muster && !new RegExp(f.muster).test(v)) fehler[f.name] = `Bitte ${f.musterText}.`;
    if (f.typ === 'zahl' || f.typ === 'auswahl' && /_id$/.test(f.name)) werte[f.name] = v === '' ? null : Number(v);
    else werte[f.name] = v;
  }
  return { werte, fehler };
}

const csrfFeld = (sitzung) => html`<input type="hidden" name="csrf" value="${sitzung.csrf}">`;
const eindeutigFehler = (e) => /UNIQUE/i.test(String(e?.message || e));

// ---------- Übersicht ----------

export async function uebersicht(request, env, sitzung) {
  const p = sitzung.person;
  const kacheln = Object.entries(MODULE).filter(([, m]) => !m.versteckt && p.darf(m.recht))
    .map(([k, m]) => html`<a class="kachel" href="/pflege/${k}"><strong>${m.titel}</strong><span>${m.beschreibung}</span></a>`);
  if (p.darf('pflege.personen')) kacheln.push(html`<a class="kachel" href="/pflege/personen"><strong>Personen und Rollen</strong><span>Administrator, Gebäudemanager, ${G.bm.titel}, Bucher</span></a>`);
  if (p.darf('pflege.einstellungen')) kacheln.push(html`<a class="kachel" href="/pflege/einstellungen"><strong>Einstellungen und Texte</strong><span>Regeln für Zugangsanträge, Nutzungsregeln, Fristen</span></a>`);
  if (p.darf('protokoll.lesen')) kacheln.push(html`<a class="kachel" href="/pflege/protokoll"><strong>Änderungsprotokoll</strong><span>Wer hat wann was geändert</span></a>`);
  if (!kacheln.length) return verboten(env, sitzung);
  return seite({ titel: 'Pflegetool', person: p, aktiv: 'pflege', umgebung: env.UMGEBUNG,
    inhalt: html`<h1>Pflegetool</h1><p class="leise">Hier werden die Stammdaten der Raumverwaltung gepflegt.</p><div class="kacheln">${kacheln}</div>` });
}

// ---------- Allgemeine Module: Liste, Formular, Speichern, Aktiv umschalten ----------

export async function modulListe(request, env, sitzung, schluessel) {
  const m = MODULE[schluessel];
  if (!m || !sitzung.person.darf(m.recht)) return verboten(env, sitzung);
  const url = new URL(request.url);
  let sql = m.liste || `SELECT t.* FROM ${m.tabelle} t`;
  const binds = [];
  const filterWert = m.filter ? url.searchParams.get(m.filter.param) : null;
  if (filterWert) { sql += ` WHERE ${m.filter.spalte} = ?`; binds.push(Number(filterWert)); }
  sql += ` ORDER BY t.aktiv DESC, ${m.ordnung.includes('.') ? m.ordnung : 't.' + m.ordnung}`;
  const zeilen = (await env.DB.prepare(sql).bind(...binds).all()).results;
  const meldung = url.searchParams.get('ok');
  const neuLink = `/pflege/${schluessel}/neu${filterWert ? `?${m.filter.param}=${filterWert}` : ''}`;

  return seite({ titel: m.titel, person: sitzung.person, aktiv: 'pflege', umgebung: env.UMGEBUNG, inhalt: html`
    <p><a href="/pflege">← Pflegetool</a>${filterWert ? html` · <a href="/pflege/${schluessel}">alle anzeigen</a>` : ''}</p>
    <div class="zeile zwischen"><h1>${m.titel}</h1><a class="knopf haupt" href="${neuLink}">${m.einzahl} anlegen</a></div>
    ${hinweis('ok', meldung)}
    <div class="karte tabelle-rahmen">
      ${zeilen.length ? html`<table>
        <caption class="nur-vorlesen">${m.titel}</caption>
        <thead><tr>${m.spalten.map(([, t]) => html`<th scope="col">${t}</th>`)}<th scope="col">Status</th><th scope="col"><span class="nur-vorlesen">Aktionen</span></th></tr></thead>
        <tbody>${zeilen.map((z) => html`<tr class="${z.aktiv ? '' : 'inaktiv'}">
          ${m.spalten.map(([s, , fmt], i) => i === 0
            ? html`<td><a href="/pflege/${schluessel}/${z.id}">${fmt ? fmt(z[s]) : z[s]}</a></td>`
            : html`<td>${fmt ? fmt(z[s]) : z[s]}</td>`)}
          <td><span class="marke-status ${z.aktiv ? 'aktiv' : 'inaktiv'}">${z.aktiv ? 'aktiv' : 'deaktiviert'}</span></td>
          <td>${m.zusatzLink ? m.zusatzLink(z) : ''}</td></tr>`)}</tbody></table>`
      : html`<p>Noch keine Einträge.</p>`}
    </div>` });
}

async function modulFormular(env, sitzung, schluessel, m, datensatz, fehler = {}, allgemein = '') {
  const felder = await Promise.all(m.felder.map((f) => feldHtml(env, f, datensatz?.[f.name], fehler[f.name])));
  const id = datensatz?.id;
  return seite({ titel: id ? `${m.einzahl} bearbeiten` : `${m.einzahl} anlegen`, person: sitzung.person, aktiv: 'pflege', umgebung: env.UMGEBUNG,
    status: Object.keys(fehler).length || allgemein ? 400 : 200, inhalt: html`
    <p><a href="/pflege/${schluessel}">← ${m.titel}</a></p>
    <div class="karte">
      <h1>${id ? `${m.einzahl} bearbeiten` : `${m.einzahl} anlegen`}</h1>
      ${hinweis('fehler', allgemein || (Object.keys(fehler).length ? 'Bitte prüfen Sie die markierten Felder.' : ''))}
      <form method="post" action="/pflege/${schluessel}/${id || 'neu'}" novalidate>
        ${csrfFeld(sitzung)}
        <div class="raster">${felder}</div>
        <div class="zeile"><button class="knopf haupt" type="submit">Speichern</button><a class="knopf" href="/pflege/${schluessel}">Abbrechen</a></div>
      </form>
    </div>
    ${id ? html`<div class="karte"><h2>${datensatz.aktiv ? 'Deaktivieren' : 'Wieder aktivieren'}</h2>
      <p class="leise">${datensatz.aktiv ? 'Deaktivierte Einträge bleiben erhalten, werden aber nicht mehr zur Auswahl angeboten. Gelöscht wird nichts.' : 'Der Eintrag wird wieder zur Auswahl angeboten.'}</p>
      <form method="post" action="/pflege/${schluessel}/${id}/aktiv">${csrfFeld(sitzung)}
        <button class="knopf" type="submit">${datensatz.aktiv ? 'Deaktivieren' : 'Wieder aktivieren'}</button></form></div>` : ''}` });
}

export async function modulBearbeiten(request, env, sitzung, schluessel, idText) {
  const m = MODULE[schluessel];
  if (!m || !sitzung.person.darf(m.recht)) return verboten(env, sitzung);
  const id = idText === 'neu' ? null : Number(idText);
  let datensatz = null;
  if (id) {
    datensatz = await env.DB.prepare(`SELECT * FROM ${m.tabelle} WHERE id = ?`).bind(id).first();
    if (!datensatz) return seite({ titel: 'Nicht gefunden', person: sitzung.person, umgebung: env.UMGEBUNG, status: 404, inhalt: html`<div class="karte"><h1>Nicht gefunden</h1></div>` });
  } else if (m.filter) {
    const fw = new URL(request.url).searchParams.get(m.filter.param);
    if (fw) datensatz = { [m.filter.spalte.replace('t.', '')]: fw };
  }

  if (request.method === 'GET') return modulFormular(env, sitzung, schluessel, m, datensatz);

  const form = await request.formData();
  if (!csrfPruefen(form, sitzung)) return ungueltigesFormular(env, sitzung);
  const { werte, fehler } = werteLesen(m.felder, form);
  const regel = !Object.keys(fehler).length && m.pruefen ? m.pruefen(werte) : null;
  if (Object.keys(fehler).length || regel) return modulFormular(env, sitzung, schluessel, m, { ...datensatz, ...werte }, fehler, regel || '');

  const spalten = Object.keys(werte);
  try {
    if (id) {
      await env.DB.prepare(`UPDATE ${m.tabelle} SET ${spalten.map((s) => `${s} = ?`).join(', ')}${m.tabelle === 'verein_ansprechpartner' ? '' : ", geaendert_am = datetime('now')"} WHERE id = ?`)
        .bind(...spalten.map((s) => werte[s]), id).run();
      await protokollieren(env, sitzung.person.id, m.tabelle, id, 'geändert', datensatz, werte);
    } else {
      const neu = await env.DB.prepare(`INSERT INTO ${m.tabelle} (${spalten.join(', ')}) VALUES (${spalten.map(() => '?').join(', ')}) RETURNING id`)
        .bind(...spalten.map((s) => werte[s])).first();
      await protokollieren(env, sitzung.person.id, m.tabelle, neu.id, 'angelegt', null, werte);
    }
  } catch (e) {
    if (eindeutigFehler(e)) return modulFormular(env, sitzung, schluessel, m, { ...datensatz, ...werte }, {}, 'Ein Eintrag mit diesem Namen existiert bereits.');
    throw e;
  }
  return weiter(`/pflege/${schluessel}?ok=${encodeURIComponent(`${m.einzahl} gespeichert.`)}`);
}

export async function modulAktivUmschalten(request, env, sitzung, schluessel, idText) {
  const m = MODULE[schluessel];
  if (!m || !sitzung.person.darf(m.recht)) return verboten(env, sitzung);
  const form = await request.formData();
  if (!csrfPruefen(form, sitzung)) return ungueltigesFormular(env, sitzung);
  const id = Number(idText);
  const z = await env.DB.prepare(`SELECT aktiv FROM ${m.tabelle} WHERE id = ?`).bind(id).first();
  if (!z) return weiter(`/pflege/${schluessel}`);
  await env.DB.prepare(`UPDATE ${m.tabelle} SET aktiv = ? WHERE id = ?`).bind(z.aktiv ? 0 : 1, id).run();
  await protokollieren(env, sitzung.person.id, m.tabelle, id, z.aktiv ? 'deaktiviert' : 'aktiviert');
  return weiter(`/pflege/${schluessel}?ok=${encodeURIComponent(z.aktiv ? `${m.einzahl} deaktiviert.` : `${m.einzahl} aktiviert.`)}`);
}

// ---------- Personen und Rollen ----------

const STATUS_TEXT = { eingeladen: 'eingeladen', aktiv: 'aktiv', deaktiviert: 'deaktiviert' };

export async function personenListe(request, env, sitzung) {
  if (!sitzung.person.darf('pflege.personen')) return verboten(env, sitzung);
  const zeilen = (await env.DB.prepare(
    `SELECT p.*, v.name AS verein,
       (SELECT group_concat(r.bezeichnung, ', ') FROM person_rolle pr JOIN rolle r ON r.id = pr.rolle_id WHERE pr.person_id = p.id) AS rollen
       FROM person p LEFT JOIN verein v ON v.id = p.verein_id
      ORDER BY p.status = 'deaktiviert', p.nachname, p.vorname`
  ).all()).results;
  const meldung = new URL(request.url).searchParams.get('ok');
  return seite({ titel: 'Personen und Rollen', person: sitzung.person, aktiv: 'pflege', umgebung: env.UMGEBUNG, inhalt: html`
    <p><a href="/pflege">← Pflegetool</a></p>
    <div class="zeile zwischen"><h1>Personen und Rollen</h1><a class="knopf haupt" href="/pflege/personen/neu">Person anlegen</a></div>
    ${hinweis('ok', meldung)}
    <div class="karte tabelle-rahmen"><table>
      <caption class="nur-vorlesen">Personen und Rollen</caption>
      <thead><tr><th scope="col">ID</th><th scope="col">Name</th><th scope="col">Kennung</th><th scope="col">Rollen</th><th scope="col">Verein</th><th scope="col">Status</th></tr></thead>
      <tbody>${zeilen.map((z) => html`<tr class="${z.status === 'deaktiviert' ? 'inaktiv' : ''}">
        <td>${z.id}</td><td><a href="/pflege/personen/${z.id}">${z.nachname}, ${z.vorname}</a></td><td>${z.kennung}</td>
        <td>${z.rollen || '–'}</td><td>${z.verein || ''}</td>
        <td><span class="marke-status ${z.status === 'aktiv' ? 'aktiv' : 'inaktiv'}">${STATUS_TEXT[z.status]}</span></td></tr>`)}</tbody>
    </table></div>` });
}

async function personFormular(env, sitzung, datensatz, rollen, fehler = {}, allgemein = '', zusatz = '') {
  const felder = await Promise.all(PERSON_FELDER.map((f) => feldHtml(env, f, datensatz?.[f.name], fehler[f.name])));
  const id = datensatz?.id;
  return seite({ titel: id ? 'Person bearbeiten' : 'Person anlegen', person: sitzung.person, aktiv: 'pflege', umgebung: env.UMGEBUNG,
    status: Object.keys(fehler).length || allgemein ? 400 : 200, inhalt: html`
    <p><a href="/pflege/personen">← Personen und Rollen</a></p>
    ${zusatz}
    <div class="karte">
      <h1>${id ? `${datensatz.vorname} ${datensatz.nachname}` : 'Person anlegen'}</h1>
      ${id ? html`<p class="leise">ID ${id} · Kennung <strong>${datensatz.kennung}</strong> · Status ${STATUS_TEXT[datensatz.status]}</p>` : html`<p class="leise">Die Zugangskennung wird automatisch vergeben. Das Passwort legt die Person selbst über einen Einladungslink fest.</p>`}
      ${hinweis('fehler', allgemein || (Object.keys(fehler).length ? 'Bitte prüfen Sie die markierten Felder.' : ''))}
      <form method="post" action="/pflege/personen/${id || 'neu'}" novalidate>
        ${csrfFeld(sitzung)}
        <div class="raster">${felder}</div>
        <fieldset class="feld"><legend><strong>Rollen</strong></legend>
          ${rollenAuswahl().map(([k, t]) => html`<label class="haken"><input type="checkbox" name="rolle" value="${k}" ${rollen.includes(k) ? roh('checked') : ''}> ${t}</label>`)}
        </fieldset>
        <div class="zeile"><button class="knopf haupt" type="submit">Speichern</button><a class="knopf" href="/pflege/personen">Abbrechen</a></div>
      </form>
    </div>
    ${id ? html`<div class="karte"><h2>Zugang</h2>
      <div class="zeile">
        ${datensatz.status !== 'deaktiviert' ? html`<form method="post" action="/pflege/personen/${id}/einladung">${csrfFeld(sitzung)}
          <button class="knopf" type="submit">${datensatz.status === 'eingeladen' ? 'Einladungslink erzeugen' : 'Link zum Zurücksetzen erzeugen'}</button></form>` : ''}
        <form method="post" action="/pflege/personen/${id}/status">${csrfFeld(sitzung)}
          <button class="knopf" type="submit">${datensatz.status === 'deaktiviert' ? 'Zugang wieder aktivieren' : 'Zugang deaktivieren'}</button></form>
      </div></div>` : ''}` });
}

async function rollenVon(env, id) {
  return (await env.DB.prepare('SELECT r.schluessel FROM person_rolle pr JOIN rolle r ON r.id = pr.rolle_id WHERE pr.person_id = ?').bind(id).all())
    .results.map((r) => r.schluessel);
}
async function anzahlAdmins(env, ohneId) {
  return (await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM person p JOIN person_rolle pr ON pr.person_id = p.id JOIN rolle r ON r.id = pr.rolle_id
      WHERE r.schluessel = 'administrator' AND p.status != 'deaktiviert' AND p.id != ?`
  ).bind(ohneId ?? 0).first()).n;
}

export async function personBearbeiten(request, env, sitzung, idText) {
  if (!sitzung.person.darf('pflege.personen')) return verboten(env, sitzung);
  const id = idText === 'neu' ? null : Number(idText);
  const datensatz = id ? await env.DB.prepare('SELECT * FROM person WHERE id = ?').bind(id).first() : null;
  if (id && !datensatz) return seite({ titel: 'Nicht gefunden', person: sitzung.person, umgebung: env.UMGEBUNG, status: 404, inhalt: html`<div class="karte"><h1>Nicht gefunden</h1></div>` });
  const bisherigeRollen = id ? await rollenVon(env, id) : [];

  if (request.method === 'GET') return personFormular(env, sitzung, datensatz, bisherigeRollen);

  const form = await request.formData();
  if (!csrfPruefen(form, sitzung)) return ungueltigesFormular(env, sitzung);
  const { werte, fehler } = werteLesen(PERSON_FELDER, form);
  const rollen = form.getAll('rolle').map(String).filter((r) => rollenAuswahl().some(([k]) => k === r));
  if (!rollen.length) fehler.rolle = 'Bitte mindestens eine Rolle wählen.';
  if (id && bisherigeRollen.includes('administrator') && !rollen.includes('administrator') && (await anzahlAdmins(env, id)) === 0) {
    return personFormular(env, sitzung, { ...datensatz, ...werte }, rollen, {}, 'Es muss mindestens ein aktiver Administrator bleiben.');
  }
  if (Object.keys(fehler).length) return personFormular(env, sitzung, { ...datensatz, ...werte }, rollen, fehler, fehler.rolle || '');

  let personId = id;
  try {
    if (id) {
      const s = Object.keys(werte);
      await env.DB.prepare(`UPDATE person SET ${s.map((k) => `${k} = ?`).join(', ')}, geaendert_am = datetime('now') WHERE id = ?`)
        .bind(...s.map((k) => werte[k]), id).run();
    } else {
      const kennung = await kennungErzeugen(env, werte.vorname, werte.nachname);
      const s = [...Object.keys(werte), 'kennung'];
      const neu = await env.DB.prepare(`INSERT INTO person (${s.join(', ')}) VALUES (${s.map(() => '?').join(', ')}) RETURNING id`)
        .bind(...Object.values(werte), kennung).first();
      personId = neu.id;
    }
  } catch (e) {
    if (eindeutigFehler(e)) return personFormular(env, sitzung, { ...datensatz, ...werte }, rollen, { email: 'Diese E-Mail-Adresse ist schon vergeben.' });
    throw e;
  }
  await env.DB.batch([
    env.DB.prepare('DELETE FROM person_rolle WHERE person_id = ?').bind(personId),
    ...rollen.map((r) => env.DB.prepare('INSERT INTO person_rolle (person_id, rolle_id) SELECT ?, id FROM rolle WHERE schluessel = ?').bind(personId, r)),
  ]);
  await protokollieren(env, sitzung.person.id, 'person', personId, id ? 'geändert' : 'angelegt', id ? { ...datensatz, passwort_hash: undefined, rollen: bisherigeRollen } : null, { ...werte, rollen });
  return weiter(id ? `/pflege/personen?ok=${encodeURIComponent('Person gespeichert.')}` : `/pflege/personen/${personId}`);
}

export async function personEinladung(request, env, sitzung, idText) {
  if (!sitzung.person.darf('pflege.personen')) return verboten(env, sitzung);
  const form = await request.formData();
  if (!csrfPruefen(form, sitzung)) return ungueltigesFormular(env, sitzung);
  const id = Number(idText);
  const p = await env.DB.prepare('SELECT * FROM person WHERE id = ?').bind(id).first();
  if (!p || p.status === 'deaktiviert') return weiter('/pflege/personen');
  const art = p.status === 'eingeladen' ? 'erstes_passwort' : 'passwort_zuruecksetzen';
  const link = await einmalLinkErzeugen(env, request, id, art);
  const verschickt = await mailSenden(env, { an: p.email, art, person: p, link });
  await protokollieren(env, sitzung.person.id, 'person', id, art === 'erstes_passwort' ? 'Einladungslink erzeugt' : 'Rücksetzlink erzeugt');
  const zusatz = verschickt
    ? hinweis('ok', `Der Link wurde an ${p.email} geschickt.`)
    : html`<div class="hinweis info" role="status"><p><strong>Der Mailversand ist noch nicht eingerichtet.</strong> Bitte geben Sie diesen Link persönlich an ${p.vorname} ${p.nachname} weiter. Er gilt nur einmal.</p>
        <p><a href="${link}">${link}</a></p></div>`;
  return personFormular(env, sitzung, p, await rollenVon(env, id), {}, '', zusatz);
}

export async function personStatus(request, env, sitzung, idText) {
  if (!sitzung.person.darf('pflege.personen')) return verboten(env, sitzung);
  const form = await request.formData();
  if (!csrfPruefen(form, sitzung)) return ungueltigesFormular(env, sitzung);
  const id = Number(idText);
  const p = await env.DB.prepare('SELECT * FROM person WHERE id = ?').bind(id).first();
  if (!p) return weiter('/pflege/personen');
  if (p.status !== 'deaktiviert') {
    if (id === sitzung.person.id) return personFormular(env, sitzung, p, await rollenVon(env, id), {}, 'Sie können Ihren eigenen Zugang nicht deaktivieren.');
    if ((await rollenVon(env, id)).includes('administrator') && (await anzahlAdmins(env, id)) === 0)
      return personFormular(env, sitzung, p, await rollenVon(env, id), {}, 'Es muss mindestens ein aktiver Administrator bleiben.');
    await env.DB.batch([
      env.DB.prepare(`UPDATE person SET status = 'deaktiviert', geaendert_am = datetime('now') WHERE id = ?`).bind(id),
      env.DB.prepare('DELETE FROM sitzung WHERE person_id = ?').bind(id),
    ]);
  } else {
    await env.DB.prepare(`UPDATE person SET status = CASE WHEN passwort_hash IS NULL THEN 'eingeladen' ELSE 'aktiv' END, geaendert_am = datetime('now') WHERE id = ?`).bind(id).run();
  }
  await protokollieren(env, sitzung.person.id, 'person', id, p.status === 'deaktiviert' ? 'Zugang aktiviert' : 'Zugang deaktiviert');
  return weiter(`/pflege/personen?ok=${encodeURIComponent('Status geändert.')}`);
}

// ---------- Einstellungen und Texte ----------

// Beschreibungen, in denen einstellbare Bezeichnungen vorkommen (sonst gilt der Text aus der Datenbank)
const beschreibungVon = (e) => ({
  antrag_neuer_verein_nur_bm: `Über neue Vereine entscheidet ${G.bm.nominativ} allein, ohne Bewertung durch den Gebäudemanager`,
  antrag_neuer_verein_mail: `E-Mail-Adresse für die Information über neue Vereine, zurzeit an ${G.dv.akkusativ} (leer = keine Mail)`,
  material_tagesliste: `Morgens Liste des bereitzustellenden Zusatzmaterials an Gebäudemanager und ${G.bm.titel} (1 = ja, 0 = nein)`,
}[e.schluessel] || e.beschreibung || e.schluessel);

function gemeindeFeld(f, wert, fehler) {
  const id = `e-${f.name}`, beschrieben = [f.hilfe ? `${id}-hilfe` : '', fehler ? `${id}-fehler` : ''].filter(Boolean).join(' ');
  const attr = html`id="${id}" name="${f.name}" ${f.pflicht ? roh('required') : ''} ${beschrieben ? html`aria-describedby="${beschrieben}"` : ''} ${fehler ? roh('aria-invalid="true"') : ''}`;
  return html`${f.gruppe ? html`<h3>${f.gruppe}</h3>` : ''}<div class="feld"><label for="${id}">${f.label}</label>
    ${f.auswahl
      ? html`<select ${attr}>${f.auswahl.map((a) => html`<option value="${a}" ${a === wert ? roh('selected') : ''}>${a}</option>`)}</select>`
      : html`<input ${attr} type="text" maxlength="${f.max}" value="${wert}">`}
    ${f.hilfe ? html`<span class="hilfe" id="${id}-hilfe">${f.hilfe}</span>` : ''}${fehler ? html`<span class="hilfe fehlertext" id="${id}-fehler">${fehler}</span>` : ''}</div>`;
}

export async function einstellungen(request, env, sitzung) {
  if (!sitzung.person.darf('pflege.einstellungen')) return verboten(env, sitzung);
  let meldung = '', fehler = '', eingabe = {}, feldfehler = {};
  if (request.method === 'POST') {
    const form = await request.formData();
    if (!csrfPruefen(form, sitzung)) return ungueltigesFormular(env, sitzung);
    const okrMail = String(form.get(REGEL_MAIL) || '').trim();
    if (okrMail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(okrMail)) {
      form.delete(REGEL_MAIL);
      fehler = `„${okrMail}“ ist keine gültige E-Mail-Adresse. Die Adresse des Dachverbands wurde nicht geändert.`;
    }
    // Namen und Bezeichnungen: nur vollständig gültig übernehmen, sonst bleiben alle wie bisher
    ({ werte: eingabe, fehler: feldfehler } = gemeindePruefen(form));
    const gueltig = !Object.keys(feldfehler).length;
    for (const [k, w] of Object.entries(eingabe)) { if (gueltig) form.set(k, w); else form.delete(k); }
    if (!gueltig) fehler = [fehler, 'Die Namen und Bezeichnungen wurden nicht geändert. Bitte prüfen Sie die markierten Felder.'].filter(Boolean).join(' ');
    const alt = (await env.DB.prepare('SELECT schluessel, wert FROM einstellung').all()).results;
    const aenderungen = alt.filter((e) => form.has(e.schluessel) && String(form.get(e.schluessel)).trim() !== e.wert);
    for (const e of aenderungen) {
      const neu = String(form.get(e.schluessel)).trim();
      await env.DB.prepare('UPDATE einstellung SET wert = ? WHERE schluessel = ?').bind(neu, e.schluessel).run();
      await protokollieren(env, sitzung.person.id, 'einstellung', null, `geändert: ${e.schluessel}`, { wert: e.wert }, { wert: neu });
    }
    if (aenderungen.some((e) => GEMEINDE_SCHLUESSEL.includes(e.schluessel))) {
      await gemeindeLaden(env);
      // Der Name der Rolle erscheint in der Liste „Personen und Rollen“
      await env.DB.prepare(`UPDATE rolle SET bezeichnung = ? WHERE schluessel = 'buergermeister'`).bind(G.bm.titel).run();
    }
    if (gueltig) eingabe = {};
    meldung = aenderungen.length ? `${aenderungen.length} Einstellung(en) gespeichert.` : fehler ? '' : 'Keine Änderungen.';
  }
  const alle = (await env.DB.prepare('SELECT * FROM einstellung ORDER BY schluessel').all()).results;
  const liste = alle.filter((e) => !REGEL_SCHLUESSEL.includes(e.schluessel) && !GEMEINDE_SCHLUESSEL.includes(e.schluessel));
  const gemeinde = GEMEINDE_FELDER.map((f) => [f, alle.find((e) => e.schluessel === f.name)]).filter(([, e]) => e);
  const regeln = REGEL_SCHLUESSEL.map((k) => alle.find((e) => e.schluessel === k)).filter(Boolean);
  return seite({ titel: 'Einstellungen und Texte', person: sitzung.person, aktiv: 'pflege', umgebung: env.UMGEBUNG, inhalt: html`
    <p><a href="/pflege">← Pflegetool</a></p><h1>Einstellungen und Texte</h1>${hinweis('fehler', fehler)}${hinweis('ok', meldung)}
    <form method="post" action="/pflege/einstellungen" class="karte" novalidate>${csrfFeld(sitzung)}
      ${gemeinde.length ? html`<h2>Namen und Bezeichnungen</h2>
      <p class="leise">Diese Angaben erscheinen auf allen Seiten, in den Mails und in der Handy-App.</p>
      ${gemeinde.map(([f, e]) => gemeindeFeld(f, eingabe[f.name] ?? e.wert, feldfehler[f.name]))}` : ''}
      <h2>Regeln für „Zugang beantragen“</h2>
      <p class="leise">Name, Anschrift und E-Mail-Adresse sind immer Pflicht. An die E-Mail-Adresse gehen der Bestätigungslink und die Zugangsdaten.</p>
      ${regeln.map((e) => html`<div class="feld"><label for="e-${e.schluessel}">${beschreibungVon(e)}</label>
        ${e.schluessel === REGEL_MAIL
          ? html`<input id="e-${e.schluessel}" name="${e.schluessel}" type="email" value="${e.wert}">`
          : html`<select id="e-${e.schluessel}" name="${e.schluessel}">
            <option value="1" ${e.wert === '1' ? roh('selected') : ''}>Ja</option><option value="0" ${e.wert === '1' ? '' : roh('selected')}>Nein</option></select>`}</div>`)}
      <h2>Weitere Einstellungen und Texte</h2>
      ${liste.map((e) => html`<div class="feld"><label for="e-${e.schluessel}">${beschreibungVon(e)}</label>
        ${e.wert.length > 40 || ['nutzungsregeln', 'rauminformationen'].includes(e.schluessel)
          ? html`<textarea id="e-${e.schluessel}" name="${e.schluessel}">${e.wert}</textarea>`
          : html`<input id="e-${e.schluessel}" name="${e.schluessel}" type="text" value="${e.wert}">`}</div>`)}
      <button class="knopf haupt" type="submit">Speichern</button>
    </form>` });
}

// ---------- Änderungsprotokoll ----------

export async function protokoll(request, env, sitzung) {
  if (!sitzung.person.darf('protokoll.lesen')) return verboten(env, sitzung);
  const zeilen = (await env.DB.prepare(
    `SELECT l.*, p.vorname, p.nachname FROM protokoll l LEFT JOIN person p ON p.id = l.person_id ORDER BY l.id DESC LIMIT 200`
  ).all()).results;
  return seite({ titel: 'Änderungsprotokoll', person: sitzung.person, aktiv: 'pflege', umgebung: env.UMGEBUNG, inhalt: html`
    <p><a href="/pflege">← Pflegetool</a></p><h1>Änderungsprotokoll</h1><p class="leise">Die letzten 200 Änderungen.</p>
    <div class="karte tabelle-rahmen"><table><caption class="nur-vorlesen">Änderungsprotokoll</caption>
      <thead><tr><th scope="col">Wann (UTC)</th><th scope="col">Wer</th><th scope="col">Bereich</th><th scope="col">Aktion</th></tr></thead>
      <tbody>${zeilen.map((z) => html`<tr><td>${z.wann}</td><td>${z.vorname ? `${z.vorname} ${z.nachname}` : '–'}</td>
        <td>${z.tabelle}${z.datensatz_id ? ` #${z.datensatz_id}` : ''}</td><td>${z.aktion}</td></tr>`)}</tbody></table></div>` });
}
