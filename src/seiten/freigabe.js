/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Freigabeseite für Gebäudemanager und Bürgermeisterin:
// Terminanfragen freigeben, ablehnen oder bei Kollision an die Bürgermeisterin übergeben,
// Registrierungen bewerten (Gebäudemanager) und endgültig entscheiden (Bürgermeisterin).
import { G } from '../lib/gemeinde.js';
import { html, seite, hinweis, weiter, verboten, ungueltigesFormular } from '../lib/html.js';
import { protokollieren, csrfPruefen } from '../lib/anmeldung.js';
import { jetzt, datumLang, datumKurz } from '../lib/zeit.js';
import { konflikte, terminLaden } from '../lib/termine.js';
import { antragsregeln, istNeuerVerein } from '../lib/antragsregeln.js';
import { mailSenden, anRollen } from '../lib/mail.js';
import { kennungErzeugen, einmalLinkErzeugen } from './konto.js';
import { wuenscheBlock } from './verlegung.js';
import { terminMaterial, materialText, terminMaterialPruefen } from '../lib/material.js';

const GRUND_VERGEBEN = 'Der Raum wurde für diese Zeit an eine andere Veranstaltung vergeben.';
const ENTSCHEIDUNG = { offen: 'noch offen', zugestimmt: 'zugestimmt', abgelehnt: 'abgelehnt' };

const darfSeite = (p) => p.darf('termin.freigeben') || p.darf('registrierung.bewerten');

// ---------- Seite ----------

async function anfragenBlock(env, sitzung) {
  const p = sitzung.person;
  const anfragen = (await env.DB.prepare(
    `SELECT t.*, r.bezeichnung AS raum_name, r.gebaeude_id, g.bezeichnung AS gebaeude_name, v.name AS verein_name,
            b.vorname AS b_vorname, b.nachname AS b_nachname,
            (SELECT group_concat(COALESCE(NULLIF(k.firma, ''), k.name), ', ') FROM termin_catering tc JOIN kontakt k ON k.id = tc.kontakt_id WHERE tc.termin_id = t.id) AS catering
       FROM termin t JOIN raum r ON r.id = t.raum_id JOIN gebaeude g ON g.id = r.gebaeude_id
       LEFT JOIN verein v ON v.id = t.verein_id JOIN person b ON b.id = t.bucher_id
      WHERE t.status = 'geplant' AND t.datum >= ? ORDER BY t.datum, t.beginn`
  ).bind(jetzt().datum).all()).results;
  for (const t of anfragen) {
    t.konflikte = await konflikte(env, t);
    t.material = materialText(await terminMaterial(env, t.id));
    t.materialFehler = t.material ? await terminMaterialPruefen(env, t.id, t) : '';
  }

  const karte = (t) => {
    const belegt = t.konflikte.some((k) => k.status === 'belegt');
    const bmEntscheidet = t.an_bm_uebergeben && !p.darf('kollision.entscheiden');
    return html`
    <article class="anfrage ${t.konflikte.length ? 'kollision' : ''}" aria-labelledby="t-${t.id}">
      <div class="zeile zwischen oben">
        <div><h3 id="t-${t.id}">${t.titel}</h3>
          <p class="leise">${datumLang(t.datum)} · ${t.beginn}–${t.ende} Uhr · ${t.raum_name} (${t.gebaeude_name})</p></div>
        <div class="zeile">
          ${t.oeffentlich ? html`<span class="marke-status">öffentlich</span>` : html`<span class="marke-status">nicht öffentlich</span>`}
          ${t.an_bm_uebergeben ? html`<span class="marke-status uebergeben">an ${G.bm.titel} übergeben</span>` : ''}
        </div>
      </div>
      <dl class="angaben">
        <dt>Angefragt von</dt><dd>${t.b_vorname} ${t.b_nachname}${t.verein_name ? html` · ${t.verein_name}` : ''}</dd>
        <dt>Kontakt</dt><dd>${t.kontakt_name} · <a href="tel:${t.kontakt_telefon.replace(/[^\d+]/g, '')}">${t.kontakt_telefon}</a> · <a href="mailto:${t.kontakt_email}">${t.kontakt_email}</a></dd>
        ${t.beschreibung ? html`<dt>Beschreibung</dt><dd>${t.beschreibung}</dd>` : ''}
        ${t.material ? html`<dt>Zusatzmaterial</dt><dd>${t.material} · <a href="/termin/${t.id}/material">ändern</a></dd>` : ''}
        ${t.catering ? html`<dt>Catering</dt><dd>${t.catering} <span class="leise">(Anfrage geht nach der Freigabe raus)</span></dd>` : ''}
        <dt>Eingegangen</dt><dd>${datumKurz(t.erstellt_am.slice(0, 10))}</dd>
      </dl>
      ${t.konflikte.length ? html`<div class="hinweis fehler"><strong>Kollision.</strong> Zur selben Zeit im selben Raum:
        <ul>${t.konflikte.map((k) => html`<li>${k.beginn}–${k.ende} Uhr: ${k.titel}${k.verein_name ? html` (${k.verein_name})` : ''} · ${k.status === 'belegt' ? 'bereits freigegeben' : 'ebenfalls angefragt'}</li>`)}</ul>
        ${belegt ? html`<p>Diese Anfrage kann nur noch abgelehnt werden.</p>` : html`<p>Wird diese Anfrage freigegeben, werden die anderen Anfragen automatisch mit dem Hinweis „${GRUND_VERGEBEN}“ abgelehnt.</p>`}</div>` : ''}
      ${t.materialFehler ? html`<p class="hinweis fehler"><strong>Zusatzmaterial reicht nicht.</strong> ${t.materialFehler} Bitte <a href="/termin/${t.id}/material">das Material ändern</a> oder die Anfrage ablehnen.</p>` : ''}
      ${bmEntscheidet ? html`<p class="hinweis info">${G.bm.Nominativ} entscheidet über diese Anfrage.</p>` : html`
      <form method="post" action="/freigaben/termin/${t.id}">
        <input type="hidden" name="csrf" value="${sitzung.csrf}">
        <div class="feld"><label for="grund-${t.id}">Begründung <span class="leise">(nur bei Ablehnung, wird der anfragenden Person mitgeteilt)</span></label>
          <textarea id="grund-${t.id}" name="grund" class="kurz" maxlength="1000"></textarea></div>
        <div class="zeile">
          ${belegt || t.materialFehler ? '' : html`<button class="knopf gruen" type="submit" name="aktion" value="freigeben">Freigeben</button>`}
          <button class="knopf" type="submit" name="aktion" value="ablehnen">Ablehnen</button>
          ${t.konflikte.length && !t.an_bm_uebergeben && !p.darf('kollision.entscheiden') ? html`<button class="knopf" type="submit" name="aktion" value="uebergeben">An ${G.bm.titel} übergeben</button>` : ''}
        </div>
      </form>`}
    </article>`;
  };
  return html`<section class="karte" aria-labelledby="h-anfragen">
    <h2 id="h-anfragen">Terminanfragen <span class="zahl">${anfragen.length}</span></h2>
    ${anfragen.length ? anfragen.map(karte) : html`<p>Zurzeit liegen keine offenen Anfragen vor.</p>`}
  </section>`;
}

async function registrierungenBlock(env, sitzung) {
  const p = sitzung.person;
  const istBm = p.darf('registrierung.entscheiden');
  const { neuerVereinNurBm } = await antragsregeln(env);
  const liste = (await env.DB.prepare(
    `SELECT r.*, v.name AS verein_name, gm.vorname AS gm_vorname, gm.nachname AS gm_nachname
       FROM registrierung r LEFT JOIN verein v ON v.id = r.verein_id LEFT JOIN person gm ON gm.id = r.gm_person_id
      WHERE r.status = 'offen' ORDER BY r.erstellt_am`
  ).all()).results;
  const karte = (r) => html`
    <article class="anfrage" aria-labelledby="r-${r.id}">
      <h3 id="r-${r.id}">${r.vorname} ${r.nachname}${r.verein_name || r.verein_name_frei ? html` <span class="leise">· ${r.verein_name || r.verein_name_frei}</span>` : ''}${istNeuerVerein(r) ? html` <span class="marke-status uebergeben">Neuer Verein</span>` : ''}</h3>
      <dl class="angaben">
        <dt>Anschrift</dt><dd>${r.strasse}, ${r.plz} ${r.ort}</dd>
        <dt>Telefon</dt><dd>${[r.telefon_festnetz && `Festnetz ${r.telefon_festnetz}`, r.telefon_handy && `Handy ${r.telefon_handy}`].filter(Boolean).join(' · ')}</dd>
        <dt>E-Mail</dt><dd><a href="mailto:${r.email}">${r.email}</a> <span class="leise">(bestätigt)</span></dd>
        ${r.zweck ? html`<dt>Veranstaltungsgrund</dt><dd>${r.zweck}</dd>` : ''}
        <dt>Regeln bestätigt</dt><dd>${datumKurz(r.regeln_bestaetigt_am.slice(0, 10))}</dd>
        <dt>Gebäudemanagement</dt><dd>${istNeuerVerein(r) && neuerVereinNurBm && r.gm_entscheidung === 'offen' ? 'entscheidet bei neuen Vereinen nicht mit' : ENTSCHEIDUNG[r.gm_entscheidung]}${r.gm_vorname ? html` (${r.gm_vorname} ${r.gm_nachname})` : ''}${r.gm_grund ? html`: ${r.gm_grund}` : ''}</dd>
        <dt>${G.bm.titel}</dt><dd>${ENTSCHEIDUNG[r.bm_entscheidung]}</dd>
      </dl>
      ${!istBm && neuerVereinNurBm && istNeuerVerein(r) ? html`<p class="hinweis info">Dieser Verein steht nicht in der Vereinsliste. Über neue Vereine entscheidet ${G.bm.nominativ}.</p>` : html`
      <form method="post" action="/freigaben/registrierung/${r.id}">
        <input type="hidden" name="csrf" value="${sitzung.csrf}">
        <div class="feld"><label for="rgrund-${r.id}">Begründung <span class="leise">(nur bei Ablehnung)</span></label>
          <textarea id="rgrund-${r.id}" name="grund" class="kurz" maxlength="1000"></textarea></div>
        <div class="zeile">${istBm ? html`
          <button class="knopf gruen" type="submit" name="aktion" value="zustimmen">Zustimmen und Konto anlegen</button>
          <button class="knopf" type="submit" name="aktion" value="ablehnen">Endgültig ablehnen</button>` : html`
          <button class="knopf gruen" type="submit" name="aktion" value="zustimmen">${r.gm_entscheidung === 'zugestimmt' ? 'Zustimmung bleibt' : 'Zustimmen'}</button>
          <button class="knopf" type="submit" name="aktion" value="ablehnen">Ablehnen</button>`}</div>
        <p class="hilfe">${istBm ? `Ihre Zustimmung legt das Konto sofort an${istNeuerVerein(r) ? ' und nimmt den Verein in die Vereinsliste auf' : ''}. Eine Ablehnung ist endgültig.` : `Ihre Bewertung geht an ${G.bm.akkusativ}. ${G.bm.Pronomen} entscheidet endgültig.`}</p>
      </form>`}
    </article>`;
  return html`<section class="karte" aria-labelledby="h-reg">
    <h2 id="h-reg">Registrierungen <span class="zahl">${liste.length}</span></h2>
    ${liste.length ? liste.map(karte) : html`<p>Zurzeit liegen keine offenen Registrierungen vor.</p>`}
  </section>`;
}

export async function freigabenSeite(request, env, sitzung, meldung = '', status = 200) {
  const p = sitzung.person;
  if (!darfSeite(p)) return verboten(env, sitzung);
  const url = new URL(request.url);
  return seite({ titel: 'Freigaben', person: p, aktiv: 'freigaben', umgebung: env.UMGEBUNG, status, inhalt: html`
    <h1>Freigaben</h1>
    ${hinweis('ok', url.searchParams.get('ok'))}${hinweis('fehler', url.searchParams.get('fehler'))}${meldung}
    ${p.darf('termin.freigeben') ? await anfragenBlock(env, sitzung) : ''}
    ${p.darf('termin.freigeben') ? await wuenscheBlock(env, sitzung) : ''}
    ${p.darf('registrierung.bewerten') ? await registrierungenBlock(env, sitzung) : ''}` });
}

// ---------- Terminanfrage entscheiden ----------

export async function terminEntscheiden(request, env, sitzung, idText) {
  const p = sitzung.person;
  if (!p.darf('termin.freigeben')) return verboten(env, sitzung);
  const f = await request.formData();
  if (!csrfPruefen(f, sitzung)) return ungueltigesFormular(env, sitzung);
  const aktion = String(f.get('aktion') || '');
  const grund = String(f.get('grund') || '').trim().slice(0, 1000);
  const t = await terminLaden(env, Number(idText));
  const zurueck = (art, text) => weiter(`/freigaben?${art}=${encodeURIComponent(text)}`);
  if (!t || t.status !== 'geplant') return zurueck('fehler', 'Diese Anfrage wurde schon bearbeitet.');
  if (t.an_bm_uebergeben && !p.darf('kollision.entscheiden')) return verboten(env, sitzung);
  const origin = new URL(request.url).origin;
  const bucher = await env.DB.prepare('SELECT * FROM person WHERE id = ?').bind(t.bucher_id).first();

  if (aktion === 'ablehnen') {
    if (!grund) return zurueck('fehler', `Bitte geben Sie für „${t.titel}“ eine Begründung für die Ablehnung an.`);
    await env.DB.prepare(`UPDATE termin SET status = 'abgelehnt', ablehnungsgrund = ?, freigabe_person_id = ?, freigabe_am = datetime('now'), geaendert_am = datetime('now') WHERE id = ?`)
      .bind(grund, p.id, t.id).run();
    await protokollieren(env, p.id, 'termin', t.id, 'abgelehnt', null, { grund });
    await mailSenden(env, { an: bucher.email, art: 'termin_abgelehnt', person: bucher, termin: { ...t, ablehnungsgrund: grund } });
    return zurueck('ok', `„${t.titel}“ wurde abgelehnt.`);
  }

  if (aktion === 'uebergeben') {
    await env.DB.prepare(`UPDATE termin SET an_bm_uebergeben = 1, geaendert_am = datetime('now') WHERE id = ?`).bind(t.id).run();
    await protokollieren(env, p.id, 'termin', t.id, `an ${G.bm.titel} übergeben`);
    await anRollen(env, ['buergermeister'], { art: 'kollision_uebergeben', termin: t, link: `${origin}/freigaben` });
    return zurueck('ok', `„${t.titel}“ liegt jetzt ${G.bm.bei}.`);
  }

  if (aktion !== 'freigeben') return zurueck('fehler', 'Unbekannte Aktion.');
  const materialFehler = await terminMaterialPruefen(env, t.id, t);
  if (materialFehler) return zurueck('fehler', `„${t.titel}“ kann nicht freigegeben werden: ${materialFehler}`);
  try {
    await env.DB.prepare(`UPDATE termin SET status = 'belegt', freigabe_person_id = ?, freigabe_am = datetime('now'), geaendert_am = datetime('now') WHERE id = ? AND status = 'geplant'`)
      .bind(p.id, t.id).run();
  } catch (e) {
    if (/UEBERSCHNEIDUNG/.test(String(e?.message || e))) return zurueck('fehler', `„${t.titel}“ kann nicht freigegeben werden: Der Raum ist zu dieser Zeit schon vergeben.`);
    if (/GESPERRT/.test(String(e?.message || e))) return zurueck('fehler', `„${t.titel}“ kann nicht freigegeben werden: Der Raum ist in dieser Zeit gesperrt.`);
    throw e;
  }
  await protokollieren(env, p.id, 'termin', t.id, 'freigegeben');
  await mailSenden(env, { an: bucher.email, art: 'termin_freigegeben', person: bucher, termin: t, link: `${origin}/termin/${t.id}` });

  // Catering-Anfragen an die gewählten Anbieter (mit den Kontaktdaten der anfragenden Person)
  const caterer = (await env.DB.prepare(
    'SELECT k.* FROM termin_catering tc JOIN kontakt k ON k.id = tc.kontakt_id WHERE tc.termin_id = ? AND tc.gesendet_am IS NULL'
  ).bind(t.id).all()).results;
  let cateringGesendet = 0;
  for (const k of caterer) {
    if (k.email && await mailSenden(env, { an: k.email, art: 'catering_anfrage', kontakt: k, termin: t })) {
      await env.DB.prepare(`UPDATE termin_catering SET gesendet_am = datetime('now') WHERE termin_id = ? AND kontakt_id = ?`).bind(t.id, k.id).run();
      await mailSenden(env, { an: t.kontakt_email, art: 'catering_kopie', kontakt: k, termin: t }); // Kopie an die anfragende Person
      cateringGesendet++;
    }
  }

  // Kollision: die anderen Anfragen zur selben Zeit werden abgelehnt.
  const verlierer = (await konflikte(env, t)).filter((k) => k.status === 'geplant');
  for (const k of verlierer) {
    await env.DB.prepare(`UPDATE termin SET status = 'abgelehnt', ablehnungsgrund = ?, freigabe_person_id = ?, freigabe_am = datetime('now'), geaendert_am = datetime('now') WHERE id = ?`)
      .bind(GRUND_VERGEBEN, p.id, k.id).run();
    await protokollieren(env, p.id, 'termin', k.id, 'abgelehnt (Kollision)', null, { zugunsten_von: t.id });
    const b = await env.DB.prepare('SELECT * FROM person WHERE id = ?').bind(k.bucher_id).first();
    await mailSenden(env, { an: b.email, art: 'termin_abgelehnt', person: b, termin: { ...k, ablehnungsgrund: GRUND_VERGEBEN } });
  }
  // Neue öffentliche Termine gehen mit dem täglichen Newsletter raus (zeitgesteuert).
  const offeneCatering = caterer.length > cateringGesendet
    ? ` ${caterer.length - cateringGesendet} Catering-Anfrage(n) konnten nicht verschickt werden (Mailversand nicht eingerichtet oder keine E-Mail-Adresse beim Anbieter).`
    : caterer.length ? ` Die Catering-Anfrage ist an ${caterer.length} Anbieter verschickt.` : '';
  return zurueck('ok', `„${t.titel}“ ist freigegeben.${verlierer.length ? ` ${verlierer.length} andere Anfrage(n) zur selben Zeit wurden abgelehnt.` : ''}${offeneCatering}`);
}

// ---------- Registrierung entscheiden ----------

export async function registrierungEntscheiden(request, env, sitzung, idText) {
  const p = sitzung.person;
  if (!p.darf('registrierung.bewerten')) return verboten(env, sitzung);
  const f = await request.formData();
  if (!csrfPruefen(f, sitzung)) return ungueltigesFormular(env, sitzung);
  const aktion = String(f.get('aktion') || '');
  const grund = String(f.get('grund') || '').trim().slice(0, 1000);
  const r = await env.DB.prepare('SELECT * FROM registrierung WHERE id = ?').bind(Number(idText)).first();
  const zurueck = (art, text) => weiter(`/freigaben?${art}=${encodeURIComponent(text)}`);
  if (!r || r.status !== 'offen') return zurueck('fehler', 'Über diese Registrierung ist schon entschieden.');
  if (!['zustimmen', 'ablehnen'].includes(aktion)) return zurueck('fehler', 'Unbekannte Aktion.');
  if (aktion === 'ablehnen' && !grund) return zurueck('fehler', `Bitte geben Sie für ${r.vorname} ${r.nachname} eine Begründung an.`);
  const name = `${r.vorname} ${r.nachname}`;

  // Neuer Verein: je nach Einstellung entscheidet die Bürgermeisterin allein
  if (!p.darf('registrierung.entscheiden') && istNeuerVerein(r) && (await antragsregeln(env)).neuerVereinNurBm) {
    return zurueck('fehler', `Über neue Vereine entscheidet ${G.bm.nominativ}.`);
  }

  // Gebäudemanager: Bewertung, die Bürgermeisterin entscheidet
  if (!p.darf('registrierung.entscheiden')) {
    const e = aktion === 'zustimmen' ? 'zugestimmt' : 'abgelehnt';
    await env.DB.prepare(`UPDATE registrierung SET gm_entscheidung = ?, gm_grund = ?, gm_person_id = ?, gm_am = datetime('now') WHERE id = ?`)
      .bind(e, aktion === 'ablehnen' ? grund : '', p.id, r.id).run();
    await protokollieren(env, p.id, 'registrierung', r.id, `Gebäudemanagement: ${e}`, null, { grund });
    await anRollen(env, ['buergermeister'], { art: 'registrierung_bewertet', registrierung: { ...r, gm_entscheidung: e }, link: `${new URL(request.url).origin}/freigaben` });
    return zurueck('ok', `Ihre Bewertung für ${name} ist gespeichert. ${G.bm.Nominativ} entscheidet endgültig.`);
  }

  // Bürgermeisterin: Ablehnung ist endgültig
  if (aktion === 'ablehnen') {
    await env.DB.prepare(`UPDATE registrierung SET status = 'abgelehnt', bm_entscheidung = 'abgelehnt', bm_grund = ?, bm_person_id = ?, bm_am = datetime('now') WHERE id = ?`)
      .bind(grund, p.id, r.id).run();
    await protokollieren(env, p.id, 'registrierung', r.id, `${G.bm.titel}: endgültig abgelehnt`, null, { grund });
    await mailSenden(env, { an: r.email, art: 'registrierung_abgelehnt', registrierung: r, grund });
    return zurueck('ok', `Die Registrierung von ${name} ist endgültig abgelehnt.`);
  }

  // Bürgermeisterin stimmt zu: Konto anlegen
  if (await env.DB.prepare('SELECT 1 FROM person WHERE email = ?').bind(r.email).first()) {
    return zurueck('fehler', `Für ${r.email} gibt es schon einen Zugang. Bitte prüfen Sie das im Pflegetool unter Personen.`);
  }
  let vereinId = r.verein_id;
  if (!vereinId && r.verein_name_frei) {
    const da = await env.DB.prepare('SELECT id FROM verein WHERE lower(name) = lower(?)').bind(r.verein_name_frei).first();
    vereinId = da ? da.id : (await env.DB.prepare('INSERT INTO verein (name) VALUES (?) RETURNING id').bind(r.verein_name_frei).first()).id;
    if (!da) await protokollieren(env, p.id, 'verein', vereinId, 'angelegt aus Registrierung', null, { name: r.verein_name_frei });
  }
  const kennung = await kennungErzeugen(env, r.vorname, r.nachname);
  const neu = await env.DB.prepare(
    `INSERT INTO person (vorname, nachname, strasse, plz, ort, telefon_festnetz, telefon_handy, email, verein_id, kennung, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'eingeladen') RETURNING id`
  ).bind(r.vorname, r.nachname, r.strasse, r.plz, r.ort, r.telefon_festnetz, r.telefon_handy, r.email, vereinId, kennung).first();
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO person_rolle (person_id, rolle_id) SELECT ?, id FROM rolle WHERE schluessel = 'bucher'`).bind(neu.id),
    env.DB.prepare(`UPDATE registrierung SET status = 'angenommen', bm_entscheidung = 'zugestimmt', bm_person_id = ?, bm_am = datetime('now'), person_id = ? WHERE id = ?`)
      .bind(p.id, neu.id, r.id),
  ]);
  await protokollieren(env, p.id, 'registrierung', r.id, `${G.bm.titel}: zugestimmt, Konto angelegt`, null, { person_id: neu.id, kennung });
  const link = await einmalLinkErzeugen(env, request, neu.id, 'erstes_passwort');
  const verschickt = await mailSenden(env, { an: r.email, art: 'registrierung_angenommen', registrierung: r, kennung, link });
  const meldung = verschickt
    ? hinweis('ok', `Das Konto für ${name} ist angelegt (Kennung ${kennung}). Die Zugangsdaten sind per E-Mail unterwegs.`)
    : html`<div class="hinweis ok" role="status"><p><strong>Das Konto für ${name} ist angelegt.</strong> Zugangskennung: <strong>${kennung}</strong></p>
        <p>Der Mailversand ist noch nicht eingerichtet. Bitte geben Sie diesen Link persönlich weiter. Er gilt 48 Stunden und nur einmal:</p>
        <p><a href="${link}">${link}</a></p></div>`;
  return freigabenSeite(new Request(new URL('/freigaben', request.url)), env, sitzung, meldung);
}
