/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Erzeugt migrations/0003_vereine.sql aus scripts/vereine-daten.js (Liste des OKR Schuby).
// Aufruf: node scripts/vereine-import.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

const quelle = readFileSync(new URL('./vereine-daten.js', import.meta.url), 'utf8');
// Die Datei definiert nur eine Konstante VEREINE; sie wird in einem leeren Kontext ausgewertet.
const vereine = vm.runInNewContext(quelle + '\n;VEREINE', Object.create(null), { timeout: 1000 });

const q = (s) => "'" + String(s ?? '').trim().replace(/'/g, "''") + "'";
// Der Urhebervermerk am Anfang dieser Datei wird auch in die erzeugte SQL-Datei übernommen.
const vermerk = readFileSync(new URL(import.meta.url), 'utf8').match(/^\/\*\n([\s\S]*?)\n \*\//)[1]
  .split('\n').map((z) => `-- ${z.replace(/^ \* ?/, '')}`);
const zeilen = [...vermerk, '', '-- Vereine aus der Liste des OKR Schuby (erzeugt von scripts/vereine-import.mjs)', ''];

for (const v of vereine) {
  const site = v.ansprechpartner.map((a) => a.website).find((w) => w) || '';
  zeilen.push(`INSERT INTO verein (name, website) VALUES (${q(v.name)}, ${q(site)});`);
  for (const a of v.ansprechpartner) {
    zeilen.push(
      `INSERT INTO verein_ansprechpartner (verein_id, name, funktion, telefon, email) ` +
      `SELECT id, ${q(a.name)}, ${q(a.funktion)}, ${q(a.telefon)}, ${q(a.email)} FROM verein WHERE name = ${q(v.name)};`
    );
  }
}

writeFileSync(new URL('../migrations/0003_vereine.sql', import.meta.url), zeilen.join('\n') + '\n');
console.log(`${vereine.length} Vereine geschrieben.`);
