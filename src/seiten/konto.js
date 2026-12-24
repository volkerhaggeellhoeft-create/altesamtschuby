/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Anmelden, Abmelden, Passwort festlegen oder zurücksetzen, Ersteinrichtung.
import { G } from '../lib/gemeinde.js';
import { html, seite, hinweis, weiter } from '../lib/html.js';
import { passwortHashen, passwortPruefen, passwortRegeln, passwortGeleakt, zufall, sha256Hex } from '../lib/sicherheit.js';
import { einstellung, protokollieren, sitzungStarten, sitzungBeenden } from '../lib/anmeldung.js';
import { erlaubt, absender, zuVieleAnfragen } from '../lib/begrenzung.js';

const istSicher = (request) => new URL(request.url).protocol === 'https:';

// ---------- Kennung und Einmal-Links ----------

export async function kennungErzeugen(env, vorname, nachname) {
  const basis = (vorname.slice(0, 1) + nachname)
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 20) || 'person';
  for (let n = 0; n < 100; n++) {
    const kandidat = n === 0 ? basis : `${basis}${n + 1}`;
    const da = await env.DB.prepare('SELECT 1 FROM person WHERE kennung = ?').bind(kandidat).first();
    if (!da) return kandidat;
  }
  return `${basis}-${zufall(4)}`;
}

export async function einmalLinkErzeugen(env, request, personId, art) {
  const stunden = Number(await einstellung(env, art === 'erstes_passwort' ? 'link_erstes_passwort_std' : 'link_zuruecksetzen_std', '1'));
  const wert = zufall(32);
  await env.DB.prepare(`INSERT INTO token (token_hash, art, person_id, laeuft_ab) VALUES (?, ?, ?, datetime('now', ?))`)
    .bind(await sha256Hex(wert), art, personId, `+${stunden} hours`).run();
  return `${new URL(request.url).origin}/passwort?token=${encodeURIComponent(wert)}`;
}

// ---------- Anmelden ----------

function anmeldeFormular(fehler = '', kennung = '') {
  return html`
  <div class="karte schmal">
    <h1>Anmelden</h1>
    <p class="leise">Für Vereine, Gebäudemanagement, ${G.bm.titel} und Verwaltung. Die öffentliche Raumübersicht ist ohne Anmeldung sichtbar.</p>
    ${hinweis('fehler', fehler)}
    <form method="post" action="/anmelden">
      <div class="feld"><label for="kennung">Zugangskennung oder E-Mail-Adresse</label>
        <input id="kennung" name="kennung" type="text" autocomplete="username" required value="${kennung}"></div>
      <div class="feld"><label for="passwort">Passwort</label>
        <input id="passwort" name="passwort" type="password" autocomplete="current-password" required></div>
      <div class="zeile zwischen">
        <button class="knopf haupt" type="submit">Anmelden</button>
        <a class="knopf" href="/passwort-vergessen">Passwort vergessen?</a>
      </div>
    </form>
  </div>`;
}

export async function anmeldenSeite(request, env) {
  return seite({ titel: 'Anmelden', inhalt: anmeldeFormular(), aktiv: 'anmelden', umgebung: env.UMGEBUNG });
}

export async function anmelden(request, env) {
  if (!(await erlaubt(env, 'anmelden', absender(request)))) return zuVieleAnfragen(env, 'anmelden');
  const f = await request.formData();
  const kennung = String(f.get('kennung') || '').trim();
  const passwort = String(f.get('passwort') || '');
  const allgemein = 'Kennung oder Passwort stimmen nicht.';
  const zeige = (text, status = 401) =>
    seite({ titel: 'Anmelden', inhalt: anmeldeFormular(text, kennung), aktiv: 'anmelden', umgebung: env.UMGEBUNG, status });

  const p = await env.DB.prepare('SELECT * FROM person WHERE kennung = ? OR email = ?').bind(kennung, kennung).first();
  if (!p || p.status !== 'aktiv' || !p.passwort_hash) return zeige(allgemein);

  if (p.gesperrt_bis && p.gesperrt_bis > new Date().toISOString().slice(0, 19).replace('T', ' ')) {
    return zeige('Zu viele Fehlversuche. Bitte versuchen Sie es in einigen Minuten erneut.', 429);
  }
  if (!(await passwortPruefen(passwort, p.passwort_hash))) {
    const max = Number(await einstellung(env, 'fehlversuche_max', '5'));
    const minuten = Number(await einstellung(env, 'sperre_minuten', '15'));
    const versuche = p.fehlversuche + 1;
    if (versuche >= max) {
      await env.DB.prepare(`UPDATE person SET fehlversuche = 0, gesperrt_bis = datetime('now', ?) WHERE id = ?`)
        .bind(`+${minuten} minutes`, p.id).run();
      await protokollieren(env, p.id, 'person', p.id, 'gesperrt nach Fehlversuchen');
    } else {
      await env.DB.prepare('UPDATE person SET fehlversuche = ? WHERE id = ?').bind(versuche, p.id).run();
    }
    return zeige(allgemein);
  }
  await env.DB.prepare(`UPDATE person SET fehlversuche = 0, gesperrt_bis = NULL, letzte_anmeldung = datetime('now') WHERE id = ?`)
    .bind(p.id).run();
  const cookie = await sitzungStarten(env, p.id, istSicher(request));
  return weiter('/', { 'Set-Cookie': cookie });
}

export async function abmelden(request, env) {
  const cookie = await sitzungBeenden(request, env, istSicher(request));
  return weiter('/', { 'Set-Cookie': cookie });
}

// ---------- Passwort festlegen (erster Zugang oder Zurücksetzen) ----------

function regelListe(regeln) {
  return html`<ul class="regeln">${regeln.map((r) => html`
    <li class="${r.ok ? 'ok' : ''}"><span class="punkt" aria-hidden="true">${r.ok ? '✓' : ''}</span>
      <span>${r.text} <span class="nur-vorlesen">${r.ok ? '(erfüllt)' : '(noch offen)'}</span></span></li>`)}</ul>`;
}

function passwortFormular(token, person, fehler = '', regeln = passwortRegeln('', '')) {
  return html`
  <div class="zeile oben">
    <div class="karte breit">
      <h1>Passwort festlegen</h1>
      <p class="leise">Ihre Zugangskennung: <strong>${person.kennung}</strong></p>
      ${hinweis('fehler', fehler)}
      <form method="post" action="/passwort">
        <input type="hidden" name="token" value="${token}">
        <div class="feld"><label for="pw1">Neues Passwort</label>
          <input id="pw1" name="passwort" type="password" autocomplete="new-password" required aria-describedby="regeln"></div>
        <div class="feld"><label for="pw2">Passwort wiederholen</label>
          <input id="pw2" name="wiederholung" type="password" autocomplete="new-password" required></div>
        <button class="knopf haupt" type="submit">Passwort speichern</button>
      </form>
    </div>
    <aside class="karte seitlich" id="regeln">
      <h2>So ist Ihr Passwort sicher</h2>
      ${regelListe(regeln)}
      <p class="leise">Außerdem darf das Passwort nicht in bekannten Datenlecks vorkommen. Ein Satz aus mehreren Wörtern ist leicht zu merken und schwer zu erraten. Das Passwort wird nur verschlüsselt gespeichert; niemand kann es lesen.</p>
    </aside>
  </div>`;
}

async function gueltigesToken(env, wert) {
  if (!wert) return null;
  return env.DB.prepare(
    `SELECT t.*, p.kennung, p.vorname FROM token t JOIN person p ON p.id = t.person_id
      WHERE t.token_hash = ? AND t.art IN ('erstes_passwort', 'passwort_zuruecksetzen')
        AND t.benutzt_am IS NULL AND t.laeuft_ab > datetime('now') AND p.status != 'deaktiviert'`
  ).bind(await sha256Hex(wert)).first();
}

const linkUngueltig = (env) => seite({
  titel: 'Link ungültig', umgebung: env.UMGEBUNG, status: 410,
  inhalt: html`<div class="karte schmal"><h1>Link nicht mehr gültig</h1>
    <p>Der Link ist abgelaufen oder wurde schon benutzt. Sie können einen neuen Link anfordern.</p>
    <a class="knopf" href="/passwort-vergessen">Neuen Link anfordern</a></div>`,
});

export async function passwortSeite(request, env) {
  const wert = new URL(request.url).searchParams.get('token');
  const t = await gueltigesToken(env, wert);
  if (!t) return linkUngueltig(env);
  return seite({ titel: 'Passwort festlegen', inhalt: passwortFormular(wert, t), umgebung: env.UMGEBUNG });
}

export async function passwortSpeichern(request, env) {
  const f = await request.formData();
  const wert = String(f.get('token') || '');
  const t = await gueltigesToken(env, wert);
  if (!t) return linkUngueltig(env);
  const passwort = String(f.get('passwort') || '');
  const regeln = passwortRegeln(passwort, String(f.get('wiederholung') || ''));
  const zeige = (fehler) => seite({ titel: 'Passwort festlegen', inhalt: passwortFormular(wert, t, fehler, regeln), umgebung: env.UMGEBUNG, status: 400 });
  if (!regeln.every((r) => r.ok)) return zeige('Das Passwort erfüllt noch nicht alle Regeln.');
  if (await passwortGeleakt(passwort)) return zeige('Dieses Passwort ist aus Datenlecks bekannt. Bitte wählen Sie ein anderes.');

  await env.DB.batch([
    env.DB.prepare(`UPDATE person SET passwort_hash = ?, status = 'aktiv', fehlversuche = 0, gesperrt_bis = NULL, geaendert_am = datetime('now') WHERE id = ?`)
      .bind(await passwortHashen(passwort), t.person_id),
    env.DB.prepare(`UPDATE token SET benutzt_am = datetime('now') WHERE token_hash = ?`).bind(t.token_hash),
    env.DB.prepare('DELETE FROM sitzung WHERE person_id = ?').bind(t.person_id),
  ]);
  await protokollieren(env, t.person_id, 'person', t.person_id, t.art === 'erstes_passwort' ? 'erstes Passwort festgelegt' : 'Passwort zurückgesetzt');
  return seite({
    titel: 'Passwort gespeichert', umgebung: env.UMGEBUNG,
    inhalt: html`<div class="karte schmal">${hinweis('ok', 'Ihr Passwort ist gespeichert.')}<a class="knopf haupt" href="/anmelden">Jetzt anmelden</a></div>`,
  });
}

// ---------- Passwort vergessen ----------

export async function vergessenSeite(request, env, meldung = '') {
  return seite({
    titel: 'Passwort vergessen', umgebung: env.UMGEBUNG,
    inhalt: html`<div class="karte schmal"><h1>Passwort vergessen</h1>
      ${meldung}
      <p class="leise">Geben Sie Ihre E-Mail-Adresse oder Kennung ein. Wenn ein Zugang existiert, schicken wir einen Link zum Zurücksetzen. Er gilt 1 Stunde.</p>
      <form method="post" action="/passwort-vergessen">
        <div class="feld"><label for="kennung">Zugangskennung oder E-Mail-Adresse</label>
          <input id="kennung" name="kennung" type="text" autocomplete="username" required></div>
        <button class="knopf haupt" type="submit">Link anfordern</button>
      </form></div>`,
  });
}

export async function vergessenAnfordern(request, env, mailSenden) {
  if (!(await erlaubt(env, 'vergessen', absender(request)))) return zuVieleAnfragen(env, 'vergessen');
  const f = await request.formData();
  const kennung = String(f.get('kennung') || '').trim();
  const p = await env.DB.prepare(`SELECT * FROM person WHERE (kennung = ? OR email = ?) AND status = 'aktiv'`).bind(kennung, kennung).first();
  let zusatz = '';
  // Ist die Höchstzahl für das Konto erreicht, bleibt die Antwort gleich, damit niemand ausprobieren kann, wer registriert ist.
  if (p && await erlaubt(env, 'vergessen_konto', p.id)) {
    const link = await einmalLinkErzeugen(env, request, p.id, 'passwort_zuruecksetzen');
    const verschickt = await mailSenden(env, { an: p.email, art: 'passwort_zuruecksetzen', person: p, link });
    // Solange der Mailversand noch nicht eingerichtet ist, zeigt nur das Testsystem den Link an.
    if (!verschickt && env.UMGEBUNG === 'test') zusatz = html`<p class="hinweis info">Testsystem: Mailversand noch nicht eingerichtet. Link: <a href="${link}">Passwort zurücksetzen</a></p>`;
  }
  return vergessenSeite(request, env, html`${hinweis('ok', 'Wenn ein Zugang zu dieser Angabe existiert, ist ein Link unterwegs.')}${zusatz}`);
}

// ---------- Ersteinrichtung: erster Administrator ----------

async function adminVorhanden(env) {
  return !!(await env.DB.prepare(
    `SELECT 1 FROM person_rolle pr JOIN rolle r ON r.id = pr.rolle_id WHERE r.schluessel = 'administrator'`
  ).first());
}

function einrichtungFormular(schluessel, fehler = '', werte = {}, regeln = passwortRegeln('', '')) {
  return html`<div class="karte schmal"><h1>Ersteinrichtung</h1>
    <p class="leise">Hier legen Sie einmalig den ersten Administrator an. Danach ist diese Seite gesperrt.</p>
    ${hinweis('fehler', fehler)}
    <form method="post" action="/einrichtung">
      <input type="hidden" name="schluessel" value="${schluessel}">
      <div class="raster">
        <div class="feld"><label for="vorname">Vorname</label><input id="vorname" name="vorname" type="text" required value="${werte.vorname || ''}"></div>
        <div class="feld"><label for="nachname">Nachname</label><input id="nachname" name="nachname" type="text" required value="${werte.nachname || ''}"></div>
      </div>
      <div class="feld"><label for="email">E-Mail-Adresse</label><input id="email" name="email" type="email" required value="${werte.email || ''}"></div>
      <div class="feld"><label for="pw1">Passwort</label><input id="pw1" name="passwort" type="password" autocomplete="new-password" required></div>
      <div class="feld"><label for="pw2">Passwort wiederholen</label><input id="pw2" name="wiederholung" type="password" autocomplete="new-password" required></div>
      ${regelListe(regeln)}
      <button class="knopf haupt" type="submit">Administrator anlegen</button>
    </form></div>`;
}

export async function einrichtung(request, env) {
  const gesperrt = () => seite({ titel: 'Ersteinrichtung', umgebung: env.UMGEBUNG, status: 404,
    inhalt: html`<div class="karte schmal"><h1>Nicht verfügbar</h1><p>Die Ersteinrichtung ist abgeschlossen oder nicht freigeschaltet.</p></div>` });
  if (!env.EINRICHTUNG_SCHLUESSEL || (await adminVorhanden(env))) return gesperrt();

  if (request.method === 'GET') {
    const s = new URL(request.url).searchParams.get('schluessel') || '';
    if (s !== env.EINRICHTUNG_SCHLUESSEL) return gesperrt();
    return seite({ titel: 'Ersteinrichtung', inhalt: einrichtungFormular(s), umgebung: env.UMGEBUNG });
  }

  const f = await request.formData();
  const s = String(f.get('schluessel') || '');
  if (s !== env.EINRICHTUNG_SCHLUESSEL) return gesperrt();
  const werte = { vorname: String(f.get('vorname') || '').trim(), nachname: String(f.get('nachname') || '').trim(), email: String(f.get('email') || '').trim() };
  const passwort = String(f.get('passwort') || '');
  const regeln = passwortRegeln(passwort, String(f.get('wiederholung') || ''));
  const zeige = (fehler) => seite({ titel: 'Ersteinrichtung', inhalt: einrichtungFormular(s, fehler, werte, regeln), umgebung: env.UMGEBUNG, status: 400 });
  if (!werte.vorname || !werte.nachname || !werte.email) return zeige('Bitte alle Felder ausfüllen.');
  if (!regeln.every((r) => r.ok)) return zeige('Das Passwort erfüllt noch nicht alle Regeln.');
  if (await passwortGeleakt(passwort)) return zeige('Dieses Passwort ist aus Datenlecks bekannt. Bitte wählen Sie ein anderes.');

  const kennung = await kennungErzeugen(env, werte.vorname, werte.nachname);
  const neu = await env.DB.prepare(
    `INSERT INTO person (vorname, nachname, email, kennung, passwort_hash, status) VALUES (?, ?, ?, ?, ?, 'aktiv') RETURNING id`
  ).bind(werte.vorname, werte.nachname, werte.email, kennung, await passwortHashen(passwort)).first();
  await env.DB.prepare(`INSERT INTO person_rolle (person_id, rolle_id) SELECT ?, id FROM rolle WHERE schluessel = 'administrator'`).bind(neu.id).run();
  await protokollieren(env, neu.id, 'person', neu.id, 'Ersteinrichtung: Administrator angelegt', null, { ...werte, kennung });
  return seite({ titel: 'Ersteinrichtung', umgebung: env.UMGEBUNG,
    inhalt: html`<div class="karte schmal">${hinweis('ok', html`Administrator angelegt. Ihre Zugangskennung: <strong>${kennung}</strong>`)}
      <a class="knopf haupt" href="/anmelden">Jetzt anmelden</a></div>` });
}
