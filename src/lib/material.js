/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Zusatzmaterial: Bestand, Verfügbarkeit zu einer Zeit und Zuordnung zu Terminen.
import { html } from './html.js';

export async function materialImGebaeude(env, gebaeudeId) {
  return (await env.DB.prepare('SELECT * FROM material WHERE aktiv = 1 AND gebaeude_id = ? ORDER BY bezeichnung').bind(gebaeudeId).all()).results;
}

export async function materialAlle(env) {
  return (await env.DB.prepare(`SELECT m.*, g.bezeichnung AS gebaeude_name FROM material m JOIN gebaeude g ON g.id = m.gebaeude_id
    WHERE m.aktiv = 1 AND g.aktiv = 1 ORDER BY g.bezeichnung, m.bezeichnung`).all()).results;
}

// Wie viel von jedem Material ist zu dieser Zeit noch frei? (Nur freigegebene Termine belegen Material.)
export async function verfuegbarkeit(env, { gebaeude_id, datum, beginn, ende, ohneTermin = 0 }) {
  const rows = (await env.DB.prepare(
    `SELECT m.*, COALESCE((SELECT sum(tm.anzahl) FROM termin_material tm JOIN termin t ON t.id = tm.termin_id
        WHERE tm.material_id = m.id AND t.status = 'belegt' AND t.id != ? AND t.datum = ? AND t.beginn < ? AND ? < t.ende), 0) AS vergeben
       FROM material m WHERE m.aktiv = 1 AND m.gebaeude_id = ? ORDER BY m.bezeichnung`
  ).bind(ohneTermin, datum, ende, beginn, gebaeude_id).all()).results;
  return rows.map((m) => ({ ...m, frei: Math.max(0, m.anzahl - m.vergeben) }));
}

// Auswahl aus einem Formular lesen: Felder material_<id> mit Stückzahl
export function auswahlLesen(f, liste) {
  const auswahl = [];
  for (const m of liste) {
    const n = Number.parseInt(String(f.get(`material_${m.id}`) || '0'), 10);
    if (Number.isFinite(n) && n > 0) auswahl.push({ material_id: m.id, anzahl: n });
  }
  return auswahl;
}

// Prüft die Auswahl gegen die freie Menge; liefert eine Fehlermeldung oder ''.
export function auswahlPruefen(auswahl, verfuegbar) {
  const fehler = [];
  for (const a of auswahl) {
    const m = verfuegbar.find((x) => x.id === a.material_id);
    if (!m) fehler.push('Ein gewähltes Material gehört nicht zum Gebäude dieses Raums.');
    else if (a.anzahl > m.frei) fehler.push(m.frei ? `${m.bezeichnung}: zu dieser Zeit sind nur noch ${m.frei} frei.` : `${m.bezeichnung}: zu dieser Zeit ist nichts mehr frei.`);
  }
  return fehler.join(' ');
}

export async function terminMaterial(env, terminId) {
  return (await env.DB.prepare(`SELECT tm.*, m.bezeichnung, m.gebaeude_id FROM termin_material tm JOIN material m ON m.id = tm.material_id
    WHERE tm.termin_id = ? ORDER BY m.bezeichnung`).bind(terminId).all()).results;
}

export const materialText = (rows) => rows.map((r) => `${r.anzahl} × ${r.bezeichnung}`).join(', ');

export async function materialSpeichern(env, terminId, auswahl) {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM termin_material WHERE termin_id = ?').bind(terminId),
    ...auswahl.map((a) => env.DB.prepare('INSERT INTO termin_material (termin_id, material_id, anzahl) VALUES (?, ?, ?)').bind(terminId, a.material_id, a.anzahl)),
  ]);
}

// Reicht das Material eines bestehenden Termins zu einer (neuen) Zeit? Liefert eine Fehlermeldung oder ''.
export async function terminMaterialPruefen(env, terminId, { gebaeude_id, datum, beginn, ende }) {
  const rows = await terminMaterial(env, terminId);
  if (!rows.length) return '';
  if (rows.some((r) => r.gebaeude_id !== gebaeude_id)) return 'Das gewählte Zusatzmaterial gehört zu einem anderen Gebäude.';
  return auswahlPruefen(rows, await verfuegbarkeit(env, { gebaeude_id, datum, beginn, ende, ohneTermin: terminId }));
}

// Formularfelder: je Material eine Stückzahl (0 = nicht gebraucht), nach Gebäude gruppiert
export function materialFelder(liste, auswahl = [], fehler = '') {
  if (!liste.length) return '';
  const wert = (id) => auswahl.find((a) => a.material_id === id)?.anzahl || 0;
  const gebaeude = [...new Set(liste.map((m) => m.gebaeude_name))];
  return html`<fieldset class="feld" ${fehler ? html`aria-describedby="material-fehler"` : ''}><legend><h2>Zusatzmaterial <span class="leise">(freiwillig)</span></h2></legend>
    <p class="hilfe">Geben Sie an, wie viel Sie brauchen. Material gibt es nur für Räume im selben Gebäude.</p>
    ${fehler ? html`<span class="fehlertext" id="material-fehler">${fehler}</span>` : ''}
    ${gebaeude.map((g) => html`${gebaeude.length > 1 ? html`<p class="leise">${g}</p>` : ''}<div class="raster">${liste.filter((m) => m.gebaeude_name === g).map((m) => html`
      <div class="feld materialfeld"><label for="material_${m.id}">${m.bezeichnung} <span class="leise">(insgesamt ${m.anzahl})</span></label>
        <input id="material_${m.id}" name="material_${m.id}" type="number" min="0" max="${m.anzahl}" step="1" inputmode="numeric" value="${wert(m.id)}"
          ${m.beschreibung ? html`aria-describedby="material_${m.id}_hilfe"` : ''}>
        ${m.beschreibung ? html`<span class="hilfe" id="material_${m.id}_hilfe">${m.beschreibung}</span>` : ''}</div>`)}</div>`)}
  </fieldset>`;
}
