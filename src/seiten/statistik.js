/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Statistik zur Raumbelegung – nur intern (Administrator, Gebäudemanager, Bürgermeisterin: Recht termin.alle_lesen).
// Gezählt werden freigegebene Termine, deren Datum im gewählten Zeitraum liegt. Jede Tabelle gibt es als CSV für Excel.
import { html, seite, verboten } from '../lib/html.js';
import { jetzt, istDatum, plusTage, datumKurz, minuten } from '../lib/zeit.js';

const MONATSNAMEN = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const darf = (sitzung) => sitzung.person.darf('termin.alle_lesen');
const zahl = (n, stellen = 0) => Number(n || 0).toLocaleString('de-DE', { minimumFractionDigits: stellen, maximumFractionDigits: stellen });
const stunden = (min) => zahl((min || 0) / 60, 1);
const tageZwischen = (von, bis) => Math.round((Date.parse(`${bis}T12:00:00Z`) - Date.parse(`${von}T12:00:00Z`)) / 86400000) + 1;

// Zeitraum aus der Adresse, Vorgabe: laufendes Jahr
function zeitraum(url) {
  const heute = jetzt().datum;
  let von = url.searchParams.get('von'), bis = url.searchParams.get('bis');
  if (!istDatum(von)) von = `${heute.slice(0, 4)}-01-01`;
  if (!istDatum(bis)) bis = `${heute.slice(0, 4)}-12-31`;
  if (bis < von) [von, bis] = [bis, von];
  if (tageZwischen(von, bis) > 3 * 366) bis = plusTage(von, 3 * 366 - 1); // höchstens drei Jahre
  const gebaeude = /^\d+$/.test(url.searchParams.get('gebaeude') || '') ? Number(url.searchParams.get('gebaeude')) : 0;
  return { von, bis, gebaeude };
}

function vorlagen(heute) {
  const j = Number(heute.slice(0, 4)), m = Number(heute.slice(5, 7));
  const monatEnde = (jj, mm) => plusTage(`${mm === 12 ? jj + 1 : jj}-${String(mm === 12 ? 1 : mm + 1).padStart(2, '0')}-01`, -1);
  const vm = m === 1 ? 12 : m - 1, vj = m === 1 ? j - 1 : j;
  const mm = String(m).padStart(2, '0'), vmm = String(vm).padStart(2, '0');
  return [
    ['Dieser Monat', `${j}-${mm}-01`, monatEnde(j, m)],
    ['Letzter Monat', `${vj}-${vmm}-01`, monatEnde(vj, vm)],
    ['Dieses Jahr', `${j}-01-01`, `${j}-12-31`],
    ['Letztes Jahr', `${j - 1}-01-01`, `${j - 1}-12-31`],
  ];
}

async function auswerten(env, { von, bis, gebaeude }) {
  const filter = gebaeude ? 'AND r.gebaeude_id = ?' : '';
  const b = (...werte) => (gebaeude ? [...werte, gebaeude] : werte);
  const dauer = `((CAST(substr(t.ende, 1, 2) AS INTEGER) * 60 + CAST(substr(t.ende, 4, 2) AS INTEGER)) - (CAST(substr(t.beginn, 1, 2) AS INTEGER) * 60 + CAST(substr(t.beginn, 4, 2) AS INTEGER)))`;
  const [raeume, vereine, monate, status, verlegungen, material, serien] = await Promise.all([
    env.DB.prepare(`SELECT r.id, r.bezeichnung, r.nutzung_von, r.nutzung_bis, g.bezeichnung AS gebaeude_name,
        count(t.id) AS anzahl, COALESCE(sum(${dauer}), 0) AS minuten
      FROM raum r JOIN gebaeude g ON g.id = r.gebaeude_id
      LEFT JOIN termin t ON t.raum_id = r.id AND t.status = 'belegt' AND t.datum BETWEEN ? AND ?
      WHERE r.aktiv = 1 ${filter} GROUP BY r.id ORDER BY g.bezeichnung, r.bezeichnung`).bind(...b(von, bis)).all(),
    env.DB.prepare(`SELECT COALESCE(v.name, 'Ohne Verein') AS name, count(*) AS anzahl, sum(${dauer}) AS minuten
      FROM termin t JOIN raum r ON r.id = t.raum_id LEFT JOIN verein v ON v.id = t.verein_id
      WHERE t.status = 'belegt' AND t.datum BETWEEN ? AND ? ${filter} GROUP BY v.id ORDER BY anzahl DESC, name`).bind(...b(von, bis)).all(),
    env.DB.prepare(`SELECT substr(t.datum, 1, 7) AS monat, count(*) AS anzahl, sum(${dauer}) AS minuten
      FROM termin t JOIN raum r ON r.id = t.raum_id
      WHERE t.status = 'belegt' AND t.datum BETWEEN ? AND ? ${filter} GROUP BY monat ORDER BY monat`).bind(...b(von, bis)).all(),
    env.DB.prepare(`SELECT t.status, count(*) AS anzahl FROM termin t JOIN raum r ON r.id = t.raum_id
      WHERE t.datum BETWEEN ? AND ? ${filter} GROUP BY t.status`).bind(...b(von, bis)).all(),
    env.DB.prepare(`SELECT vl.status, count(*) AS anzahl FROM verlegung vl JOIN raum r ON r.id = vl.raum_id
      WHERE vl.datum BETWEEN ? AND ? ${filter} GROUP BY vl.status`).bind(...b(von, bis)).all(),
    env.DB.prepare(`SELECT m.bezeichnung, m.anzahl AS bestand, count(DISTINCT t.id) AS termine, sum(tm.anzahl) AS stueck
      FROM termin_material tm JOIN material m ON m.id = tm.material_id JOIN termin t ON t.id = tm.termin_id JOIN raum r ON r.id = t.raum_id
      WHERE t.status = 'belegt' AND t.datum BETWEEN ? AND ? ${filter} GROUP BY m.id ORDER BY termine DESC, m.bezeichnung`).bind(...b(von, bis)).all(),
    env.DB.prepare(`SELECT count(DISTINCT t.serie_id) AS serien, count(*) AS termine FROM termin t JOIN raum r ON r.id = t.raum_id
      WHERE t.status = 'belegt' AND t.serie_id IS NOT NULL AND t.datum BETWEEN ? AND ? ${filter}`).bind(...b(von, bis)).first(),
  ]);
  const tage = tageZwischen(von, bis);
  const raumListe = raeume.results.map((r) => {
    const moeglich = tage * Math.max(0, minuten(r.nutzung_bis) - minuten(r.nutzung_von));
    return { ...r, auslastung: moeglich ? Math.min(100, (r.minuten / moeglich) * 100) : 0 };
  });
  // Alle Monate des Zeitraums, auch ohne Veranstaltungen
  const monatsListe = [];
  for (let d = `${von.slice(0, 7)}-01`; d <= bis; ) {
    const k = d.slice(0, 7);
    const m = monate.results.find((x) => x.monat === k);
    monatsListe.push({ monat: k, name: `${MONATSNAMEN[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`, anzahl: m?.anzahl || 0, minuten: m?.minuten || 0 });
    const j = Number(k.slice(0, 4)), mo = Number(k.slice(5, 7));
    d = mo === 12 ? `${j + 1}-01-01` : `${j}-${String(mo + 1).padStart(2, '0')}-01`;
  }
  const st = Object.fromEntries(status.results.map((x) => [x.status, x.anzahl]));
  const vl = Object.fromEntries(verlegungen.results.map((x) => [x.status, x.anzahl]));
  return { raeume: raumListe, vereine: vereine.results, monate: monatsListe, material: material.results, serien, tage,
    vorgaenge: [
      ['Anfragen und Termine insgesamt', Object.values(st).reduce((a, n) => a + n, 0)],
      ['Freigegeben', st.belegt || 0], ['Noch offen', st.geplant || 0], ['Abgelehnt', st.abgelehnt || 0], ['Abgesagt', st.abgesagt || 0],
      ['Davon Serientermine (freigegeben)', serien?.termine || 0],
      ['Verlegungswünsche', Object.values(vl).reduce((a, n) => a + n, 0)], ['Verlegungswünsche freigegeben', vl.freigegeben || 0], ['Verlegungswünsche abgelehnt', vl.abgelehnt || 0],
    ] };
}

// Balken ohne Inline-Stile (strenge CSP): Breite in 5-%-Schritten über Klassen
const balken = (anteil) => html`<span class="balken" aria-hidden="true"><span class="balken-fuellung bw-${Math.round(Math.max(0, Math.min(100, anteil)) / 5) * 5}"></span></span>`;

export async function seiteZeigen(request, env, sitzung) {
  if (!darf(sitzung)) return verboten(env, sitzung);
  const url = new URL(request.url);
  const z = zeitraum(url);
  const gebaeudeListe = (await env.DB.prepare('SELECT id, bezeichnung FROM gebaeude WHERE aktiv = 1 ORDER BY bezeichnung').all()).results;
  const d = await auswerten(env, z);
  const q = (tabelle) => `/statistik.csv?tabelle=${tabelle}&von=${z.von}&bis=${z.bis}${z.gebaeude ? `&gebaeude=${z.gebaeude}` : ''}`;
  const csv = (tabelle) => html`<a class="knopf klein" href="${q(tabelle)}" download>Als Excel-Datei (CSV)</a>`;
  const maxMonat = Math.max(1, ...d.monate.map((m) => m.anzahl));
  const summe = d.raeume.reduce((a, r) => ({ anzahl: a.anzahl + r.anzahl, minuten: a.minuten + r.minuten }), { anzahl: 0, minuten: 0 });
  return seite({ titel: 'Statistik', person: sitzung.person, aktiv: 'statistik', umgebung: env.UMGEBUNG, inhalt: html`
    <div class="karte">
      <h1>Statistik</h1>
      <p class="leise">Gezählt werden freigegebene Termine, deren Datum im Zeitraum liegt, auch künftige. Die Auslastung misst die gebuchten Stunden an den nutzbaren Stunden des Raums an allen Tagen des Zeitraums.</p>
      <form method="get" action="/statistik" class="statistik-filter">
        <div class="feld"><label for="von">Von</label><input id="von" name="von" type="date" value="${z.von}"></div>
        <div class="feld"><label for="bis">Bis</label><input id="bis" name="bis" type="date" value="${z.bis}"></div>
        ${gebaeudeListe.length > 1 ? html`<div class="feld"><label for="gebaeude">Gebäude</label><select id="gebaeude" name="gebaeude"><option value="">Alle Gebäude</option>
          ${gebaeudeListe.map((g) => html`<option value="${g.id}" ${g.id === z.gebaeude ? html`selected` : ''}>${g.bezeichnung}</option>`)}</select></div>` : ''}
        <button class="knopf haupt" type="submit">Anzeigen</button>
      </form>
      <p class="zeile">${vorlagen(jetzt().datum).map(([text, von, bis]) => html`<a class="knopf klein" href="/statistik?von=${von}&amp;bis=${bis}${z.gebaeude ? `&gebaeude=${z.gebaeude}` : ''}" ${von === z.von && bis === z.bis ? html`aria-current="true"` : ''}>${text}</a>`)}</p>
      <div class="kennzahlen">
        <div><strong>${zahl(summe.anzahl)}</strong><span>Veranstaltungen</span></div>
        <div><strong>${stunden(summe.minuten)}</strong><span>gebuchte Stunden</span></div>
        <div><strong>${zahl(d.serien?.serien || 0)}</strong><span>Serien</span></div>
      </div>
      <p class="leise">${datumKurz(z.von)} bis ${datumKurz(z.bis)} (${zahl(d.tage)} Tage)</p>
    </div>

    <section class="karte" aria-labelledby="h-monate">
      <div class="zeile zwischen"><h2 id="h-monate">Veranstaltungen je Monat</h2>${csv('monate')}</div>
      <div class="tabelle-rahmen"><table class="statistik-tabelle">
        <thead><tr><th scope="col">Monat</th><th scope="col">Veranstaltungen</th><th scope="col">Stunden</th><th scope="col" class="balken-spalte"><span class="nur-vorlesen">Balken</span></th></tr></thead>
        <tbody>${d.monate.map((m) => html`<tr><th scope="row">${m.name}</th><td class="zahl-spalte">${zahl(m.anzahl)}</td><td class="zahl-spalte">${stunden(m.minuten)}</td><td class="balken-spalte">${balken((m.anzahl / maxMonat) * 100)}</td></tr>`)}</tbody>
      </table></div>
    </section>

    <section class="karte" aria-labelledby="h-raeume">
      <div class="zeile zwischen"><h2 id="h-raeume">Je Raum</h2>${csv('raeume')}</div>
      <div class="tabelle-rahmen"><table class="statistik-tabelle">
        <thead><tr><th scope="col">Raum</th><th scope="col">Veranstaltungen</th><th scope="col">Stunden</th><th scope="col">Auslastung</th><th scope="col" class="balken-spalte"><span class="nur-vorlesen">Balken</span></th></tr></thead>
        <tbody>${d.raeume.map((r) => html`<tr><th scope="row">${r.bezeichnung}${gebaeudeListe.length > 1 ? html`<br><span class="leise">${r.gebaeude_name}</span>` : ''}</th>
          <td class="zahl-spalte">${zahl(r.anzahl)}</td><td class="zahl-spalte">${stunden(r.minuten)}</td><td class="zahl-spalte">${zahl(r.auslastung, 1)} %</td><td class="balken-spalte">${balken(r.auslastung)}</td></tr>`)}</tbody>
      </table></div>
    </section>

    <section class="karte" aria-labelledby="h-vereine">
      <div class="zeile zwischen"><h2 id="h-vereine">Je Verein</h2>${csv('vereine')}</div>
      ${d.vereine.length ? html`<div class="tabelle-rahmen"><table class="statistik-tabelle">
        <thead><tr><th scope="col">Verein</th><th scope="col">Veranstaltungen</th><th scope="col">Stunden</th></tr></thead>
        <tbody>${d.vereine.map((v) => html`<tr><th scope="row">${v.name}</th><td class="zahl-spalte">${zahl(v.anzahl)}</td><td class="zahl-spalte">${stunden(v.minuten)}</td></tr>`)}</tbody>
      </table></div>` : html`<p>Im Zeitraum gibt es keine freigegebenen Veranstaltungen.</p>`}
    </section>

    <section class="karte" aria-labelledby="h-vorgaenge">
      <div class="zeile zwischen"><h2 id="h-vorgaenge">Anfragen und Vorgänge</h2>${csv('vorgaenge')}</div>
      <div class="tabelle-rahmen"><table class="statistik-tabelle">
        <thead><tr><th scope="col">Vorgang</th><th scope="col">Anzahl</th></tr></thead>
        <tbody>${d.vorgaenge.map(([text, n]) => html`<tr><th scope="row">${text}</th><td class="zahl-spalte">${zahl(n)}</td></tr>`)}</tbody>
      </table></div>
    </section>

    <section class="karte" aria-labelledby="h-material">
      <div class="zeile zwischen"><h2 id="h-material">Zusatzmaterial</h2>${d.material.length ? csv('material') : ''}</div>
      ${d.material.length ? html`<div class="tabelle-rahmen"><table class="statistik-tabelle">
        <thead><tr><th scope="col">Material</th><th scope="col">Bestand</th><th scope="col">Gebucht bei Terminen</th><th scope="col">Stück insgesamt</th></tr></thead>
        <tbody>${d.material.map((m) => html`<tr><th scope="row">${m.bezeichnung}</th><td class="zahl-spalte">${zahl(m.bestand)}</td><td class="zahl-spalte">${zahl(m.termine)}</td><td class="zahl-spalte">${zahl(m.stueck)}</td></tr>`)}</tbody>
      </table></div>` : html`<p>Im Zeitraum wurde kein Zusatzmaterial gebucht.</p>`}
    </section>` });
}

// CSV für Excel (deutsch): Semikolon, Dezimalkomma, UTF-8 mit BOM
const zelle = (v) => {
  const s = typeof v === 'number' ? String(v).replace('.', ',') : String(v ?? '');
  return /[";\r\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"` : s;
};

export async function csvHerunterladen(request, env, sitzung) {
  if (!darf(sitzung)) return verboten(env, sitzung);
  const url = new URL(request.url);
  const z = zeitraum(url);
  const d = await auswerten(env, z);
  const runde = (n, s = 1) => Math.round(n * 10 ** s) / 10 ** s;
  const tabellen = {
    monate: [['Monat', 'Veranstaltungen', 'Stunden'], ...d.monate.map((m) => [m.name, m.anzahl, runde(m.minuten / 60)])],
    raeume: [['Gebäude', 'Raum', 'Veranstaltungen', 'Stunden', 'Auslastung in %'], ...d.raeume.map((r) => [r.gebaeude_name, r.bezeichnung, r.anzahl, runde(r.minuten / 60), runde(r.auslastung)])],
    vereine: [['Verein', 'Veranstaltungen', 'Stunden'], ...d.vereine.map((v) => [v.name, v.anzahl, runde(v.minuten / 60)])],
    vorgaenge: [['Vorgang', 'Anzahl'], ...d.vorgaenge],
    material: [['Material', 'Bestand', 'Gebucht bei Terminen', 'Stück insgesamt'], ...d.material.map((m) => [m.bezeichnung, m.bestand, m.termine, m.stueck])],
  };
  const name = tabellen[url.searchParams.get('tabelle')] ? url.searchParams.get('tabelle') : 'raeume';
  const text = '\uFEFF' + tabellen[name].map((zeile) => zeile.map(zelle).join(';')).join('\r\n') + '\r\n';
  return new Response(text, { headers: {
    'content-type': 'text/csv; charset=utf-8',
    'content-disposition': `attachment; filename="statistik-${name}-${z.von}-bis-${z.bis}.csv"`,
    'cache-control': 'no-store',
  } });
}
