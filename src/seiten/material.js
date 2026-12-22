/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Zusatzmaterial eines Termins nachträglich ändern (Gebäudemanager und Bürgermeisterin).
import { html, seite, hinweis, weiter, verboten, ungueltigesFormular } from '../lib/html.js';
import { protokollieren, csrfPruefen } from '../lib/anmeldung.js';
import { jetzt, datumLang } from '../lib/zeit.js';
import { terminLaden } from '../lib/termine.js';
import { materialImGebaeude, materialFelder, auswahlLesen, auswahlPruefen, verfuegbarkeit, terminMaterial, materialSpeichern, materialText } from '../lib/material.js';

async function aenderbar(env, sitzung, idText) {
  if (!sitzung.person.darf('termin.freigeben')) return null;
  const t = await terminLaden(env, Number(idText));
  return t && ['geplant', 'belegt'].includes(t.status) && t.datum >= jetzt().datum ? t : null;
}

async function formularSeite(env, sitzung, t, auswahl, fehler = '', status = 200) {
  const verf = await verfuegbarkeit(env, { gebaeude_id: t.gebaeude_id, datum: t.datum, beginn: t.beginn, ende: t.ende, ohneTermin: t.id });
  const liste = (await materialImGebaeude(env, t.gebaeude_id)).map((m) => ({ ...m, gebaeude_name: t.gebaeude_name }));
  return seite({ titel: 'Zusatzmaterial ändern', person: sitzung.person, aktiv: 'freigaben', umgebung: env.UMGEBUNG, status, inhalt: html`
    <div class="karte schmal-breit">
      <p><a href="/termin/${t.id}">‹ Zurück zum Termin</a></p>
      <h1>Zusatzmaterial ändern</h1>
      <p><strong>${t.titel}</strong><br>${datumLang(t.datum)}, ${t.beginn} bis ${t.ende} Uhr, ${t.raum_name}</p>
      ${liste.length ? html`<p class="leise">Zu dieser Zeit noch frei: ${verf.map((m) => `${m.bezeichnung} ${m.frei} von ${m.anzahl}`).join(', ')}.</p>`
        : hinweis('info', 'Für dieses Gebäude ist kein Zusatzmaterial erfasst. Der Administrator kann es im Pflegetool anlegen.')}
      ${hinweis('fehler', fehler)}
      ${liste.length ? html`<form method="post" action="/termin/${t.id}/material" novalidate>
        <input type="hidden" name="csrf" value="${sitzung.csrf}">
        ${materialFelder(liste, auswahl)}
        <button class="knopf haupt" type="submit">Speichern</button>
      </form>` : ''}
    </div>` });
}

export async function seiteZeigen(request, env, sitzung, idText) {
  const t = await aenderbar(env, sitzung, idText);
  if (!t) return sitzung.person.darf('termin.freigeben') ? weiter(`/termin/${idText}`) : verboten(env, sitzung);
  return formularSeite(env, sitzung, t, await terminMaterial(env, t.id));
}

export async function speichern(request, env, sitzung, idText) {
  const f = await request.formData();
  if (!csrfPruefen(f, sitzung)) return ungueltigesFormular(env, sitzung);
  const t = await aenderbar(env, sitzung, idText);
  if (!t) return sitzung.person.darf('termin.freigeben') ? weiter(`/termin/${idText}`) : verboten(env, sitzung);
  const auswahl = auswahlLesen(f, await materialImGebaeude(env, t.gebaeude_id));
  // Für freigegebene Termine muss das Material reichen; bei Anfragen wird es bei der Freigabe geprüft.
  if (t.status === 'belegt') {
    const fehler = auswahlPruefen(auswahl, await verfuegbarkeit(env, { gebaeude_id: t.gebaeude_id, datum: t.datum, beginn: t.beginn, ende: t.ende, ohneTermin: t.id }));
    if (fehler) return formularSeite(env, sitzung, t, auswahl, fehler, 400);
  }
  const vorher = materialText(await terminMaterial(env, t.id));
  await materialSpeichern(env, t.id, auswahl);
  const nachher = materialText(await terminMaterial(env, t.id));
  await protokollieren(env, sitzung.person.id, 'termin', t.id, 'Zusatzmaterial geändert', { material: vorher }, { material: nachher });
  return weiter(`/termin/${t.id}?ok=${encodeURIComponent(nachher ? `Zusatzmaterial gespeichert: ${nachher}.` : 'Zusatzmaterial entfernt.')}`);
}
