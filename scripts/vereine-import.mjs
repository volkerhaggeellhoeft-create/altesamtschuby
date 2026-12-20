// Erzeugt migrations/0003_vereine.sql aus scripts/vereine-daten.js (Liste des OKR Schuby).
// Aufruf: node scripts/vereine-import.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

const quelle = readFileSync(new URL('./vereine-daten.js', import.meta.url), 'utf8');
// Die Datei definiert nur eine Konstante VEREINE; sie wird in einem leeren Kontext ausgewertet.
const vereine = vm.runInNewContext(quelle + '\n;VEREINE', Object.create(null), { timeout: 1000 });

const q = (s) => "'" + String(s ?? '').trim().replace(/'/g, "''") + "'";
const zeilen = ['-- Vereine aus der Liste des OKR Schuby (erzeugt von scripts/vereine-import.mjs)', ''];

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
