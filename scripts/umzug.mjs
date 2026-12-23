/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Hilfsprogramm für den Umzug in ein anderes Cloudflare-Konto. Aufruf im Ordner der Raumverwaltung:
//   node scripts/umzug.mjs pruefen            prüft sicherung.sql und schreibt sicherung-umzug.sql
//   node scripts/umzug.mjs datenbank <id>     trägt die neue Datenbank-ID in wrangler.toml ein
//   node scripts/umzug.mjs vergleichen        vergleicht die neue Datenbank mit der Sicherung
//   node scripts/umzug.mjs adresse <adresse>  trägt die neue Internetadresse ein
// Warum "pruefen": wrangler d1 export schreibt die Tabellen samt Inhalt nacheinander. Verweist eine Tabelle auf
// eine später angelegte (termin -> sperre), bricht das Einspielen mit "no such table" ab. Hier werden deshalb
// zuerst alle Tabellen angelegt und dann die Daten in der Reihenfolge ihrer Verweise eingefügt.
import { readFileSync, writeFileSync, existsSync, copyFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HIER = dirname(fileURLToPath(import.meta.url));
const ORDNER = join(HIER, '..');
const pfad = (name) => join(ORDNER, name);
const SICHERUNG = pfad('sicherung.sql');
const FERTIG = pfad('sicherung-umzug.sql');
const TOML = pfad('wrangler.toml');
const TOML_ALT = pfad('wrangler-alt.toml');

function abbruch(text) {
  console.error(`\nSTOPP: ${text}\n`);
  process.exit(1);
}

// Zerlegt SQL in einzelne Anweisungen. Beachtet Texte in Anführungszeichen, Kommentare und Trigger (BEGIN ... END;).
function zerlegen(sql) {
  const teile = [];
  let start = 0;
  for (let i = 0; i < sql.length; i++) {
    const z = sql[i];
    if (z === "'" || z === '"') {
      i = sql.indexOf(z, i + 1);
      if (i < 0) return { teile, rest: sql.slice(start) };
    } else if (z === '-' && sql[i + 1] === '-') {
      i = sql.indexOf('\n', i);
      if (i < 0) break;
    } else if (z === ';') {
      const text = sql.slice(start, i + 1).trim();
      if (/^CREATE TRIGGER/i.test(text) && !/\bEND\s*;$/i.test(text)) continue;
      teile.push(text);
      start = i + 1;
    }
  }
  return { teile, rest: sql.slice(start).trim() };
}

const tabelleVon = (anweisung) => anweisung.match(/^INSERT INTO\s+"?(\w+)"?/i)?.[1];

async function einlesen(anweisungen) {
  process.emitWarning = () => {}; // unterdrückt den Hinweis, dass node:sqlite noch als Versuch gilt
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(':memory:'); // prüft Verweise zwischen Tabellen, wie Cloudflare
  for (const a of anweisungen) db.exec(a);
  return db;
}

const tabellen = (db) => db.prepare(`SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`).all().map((t) => t.name);
const zaehlSql = (namen) => `SELECT ${namen.map((n) => `(SELECT COUNT(*) FROM ${n}) AS ${n}`).join(', ')}`;

async function pruefen() {
  if (!existsSync(SICHERUNG)) abbruch('Die Datei sicherung.sql liegt nicht im Ordner der Raumverwaltung.');
  const { teile, rest } = zerlegen(readFileSync(SICHERUNG, 'utf8'));
  if (rest || !teile.length) abbruch('Die Sicherung ist unvollständig. Bitte noch einmal erstellen.');

  const anlegen = teile.filter((a) => /^CREATE TABLE/i.test(a));
  const danach = teile.filter((a) => /^CREATE (UNIQUE )?(INDEX|TRIGGER|VIEW)/i.test(a));
  const zaehler = teile.filter((a) => /sqlite_sequence/i.test(a) && !/^CREATE/i.test(a) && ['sqlite_sequence', undefined].includes(tabelleVon(a)));
  const daten = teile.filter((a) => tabelleVon(a) && !zaehler.includes(a));
  const uebrig = teile.filter((a) => ![anlegen, danach, zaehler, daten].some((g) => g.includes(a)) && !/^PRAGMA/i.test(a));
  if (uebrig.length) abbruch(`Unerwarteter Inhalt in der Sicherung (${uebrig[0].slice(0, 40)} ...).`);

  // Reihenfolge: eine Tabelle kommt erst, wenn alle Tabellen fertig sind, auf die sie verweist.
  const schema = await einlesen(anlegen);
  const namen = tabellen(schema);
  const folge = [];
  const besuchen = (name) => {
    if (folge.includes(name)) return;
    for (const v of schema.prepare(`PRAGMA foreign_key_list("${name}")`).all()) if (v.table !== name) besuchen(v.table);
    folge.push(name);
  };
  namen.forEach(besuchen);
  schema.close();
  const sortiert = folge.flatMap((name) => daten.filter((a) => tabelleVon(a) === name));
  if (sortiert.length !== daten.length) abbruch('Nicht alle Daten lassen sich einer Tabelle zuordnen.');
  const neu = [...anlegen, ...sortiert, ...zaehler, ...danach];

  let db;
  try { db = await einlesen(neu); } catch (e) { abbruch(`Das probeweise Einspielen ist fehlgeschlagen: ${e.message}`); }

  // Vollständig? Alle Tabellen, Indizes und Trigger der bereits eingespielten Migrationen müssen da sein.
  const eingespielt = db.prepare('SELECT name FROM d1_migrations').all().map((m) => m.name);
  const vorhanden = new Set(db.prepare('SELECT name FROM sqlite_schema').all().map((s) => s.name));
  const migrationen = readdirSync(pfad('migrations')).filter((d) => d.endsWith('.sql')).sort();
  const fehlt = migrationen.filter((d) => eingespielt.includes(d)).flatMap((d) => [...readFileSync(join(pfad('migrations'), d), 'utf8')
    .matchAll(/^CREATE (?:UNIQUE )?(?:TABLE|INDEX|TRIGGER) (?:IF NOT EXISTS )?(\w+)/gim)].map((t) => t[1])).filter((n) => !vorhanden.has(n));
  if (fehlt.length) abbruch(`In der Sicherung fehlt: ${fehlt.join(', ')}. Bitte noch einmal erstellen.`);
  const zahlen = db.prepare(zaehlSql(namen)).get();
  const admins = db.prepare(`SELECT COUNT(DISTINCT p.id) AS n FROM person p JOIN person_rolle pr ON pr.person_id = p.id JOIN rolle r ON r.id = pr.rolle_id
    WHERE r.schluessel = 'administrator' AND p.status = 'aktiv' AND p.passwort_hash IS NOT NULL`).get().n;
  db.close();

  console.log('\nInhalt der Sicherung:');
  for (const [name, text] of [['gebaeude', 'Gebäude'], ['raum', 'Räume'], ['verein', 'Vereine'], ['person', 'Personen'], ['termin', 'Raumtermine'], ['veranstaltung', 'Veranstaltungen'], ['newsletter', 'Newsletter-Adressen']]) {
    if (name in zahlen) console.log(`  ${text.padEnd(20)} ${zahlen[name]}`);
  }
  console.log(`  ${'Administratoren'.padEnd(20)} ${admins}`);
  const offen = migrationen.filter((d) => !eingespielt.includes(d));
  if (offen.length) console.log(`\nHinweis: ${offen.length} Datenbank-Erweiterung(en) kommen beim Veröffentlichen dazu.`);
  if (!admins) abbruch('In der Sicherung ist kein aktiver Administrator. Bitte nicht weitermachen und melden.');

  writeFileSync(FERTIG, neu.join('\n') + '\n');
  console.log('\nALLES IN ORDNUNG: Die Sicherung ist vollständig, sicherung-umzug.sql wurde erstellt.\n');
}

function tomlAendern(schluessel, wert) {
  const text = readFileSync(TOML, 'utf8');
  const muster = new RegExp(`^(\\s*${schluessel}\\s*=\\s*)"[^"]*"`, 'gm');
  if ((text.match(muster) || []).length !== 1) abbruch(`In wrangler.toml steht ${schluessel} nicht genau einmal. Bitte melden.`);
  if (!existsSync(TOML_ALT)) copyFileSync(TOML, TOML_ALT);
  writeFileSync(TOML, text.replace(muster, `$1"${wert}"`));
}

function datenbank(id) {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id || '')) abbruch('Das ist keine Datenbank-ID. Sie sieht so aus: 12345678-1234-1234-1234-123456789abc');
  const alt = (existsSync(TOML_ALT) ? readFileSync(TOML_ALT, 'utf8') : readFileSync(TOML, 'utf8')).match(/^\s*database_id\s*=\s*"([^"]*)"/m)?.[1];
  if (id === alt) abbruch('Das ist die ID der alten Datenbank. Gebraucht wird die ID der neuen.');
  tomlAendern('database_id', id);
  console.log('\nERLEDIGT: Die neue Datenbank steht in wrangler.toml. Die bisherige Fassung liegt in wrangler-alt.toml.\n');
}

function adresse(eingabe) {
  let url;
  try { url = new URL(eingabe); } catch { abbruch('Bitte die ganze Adresse angeben, beginnend mit https://'); }
  if (url.protocol !== 'https:') abbruch('Die Adresse muss mit https:// beginnen.');
  if (url.hostname.endsWith('.altesamt-schuby.workers.dev')) abbruch('Das ist die alte Adresse. Gebraucht wird die neue.');
  tomlAendern('BASIS_URL', url.origin);
  const vorlage = readFileSync(join(HIER, 'umzug-hinweis', 'wrangler.toml'), 'utf8');
  writeFileSync(join(HIER, 'umzug-hinweis', 'wrangler.toml'), vorlage.replace(/^NEUE_ADRESSE = ".*"/m, `NEUE_ADRESSE = "${url.origin}"`));
  console.log(`\nERLEDIGT: Die neue Adresse ist eingetragen: ${url.origin}\n`);
}

async function vergleichen(wo = '--remote') {
  if (!existsSync(FERTIG)) abbruch('sicherung-umzug.sql fehlt. Bitte zuerst: node scripts/umzug.mjs pruefen');
  const db = await einlesen(zerlegen(readFileSync(FERTIG, 'utf8')).teile);
  const namen = tabellen(db);
  const soll = db.prepare(zaehlSql(namen)).get();
  const lauf = spawnSync(process.execPath, [pfad('node_modules/wrangler/bin/wrangler.js'), 'd1', 'execute', 'raumverwaltung', wo, '--json', '--command', zaehlSql(namen)], { cwd: ORDNER, encoding: 'utf8' });
  let ist;
  try { ist = JSON.parse(lauf.stdout.slice(lauf.stdout.indexOf('[')))[0].results[0]; } catch { abbruch(`Die neue Datenbank ließ sich nicht abfragen.\n${lauf.stdout}${lauf.stderr}`); }
  const anders = namen.filter((n) => ist[n] !== soll[n]);
  if (anders.length) abbruch(`Unterschiede in: ${anders.map((n) => `${n} (Sicherung ${soll[n]}, neu ${ist[n]})`).join(', ')}`);
  console.log(`\nALLES IN ORDNUNG: Alle ${namen.length} Tabellen enthalten gleich viele Einträge wie die Sicherung.\n`);
}

const [befehl, wert] = process.argv.slice(2);
if (befehl === 'pruefen') await pruefen();
else if (befehl === 'datenbank') datenbank(wert);
else if (befehl === 'adresse') adresse(wert);
else if (befehl === 'vergleichen') await vergleichen(wert);
else abbruch('Bitte einen Befehl angeben: pruefen, datenbank, vergleichen oder adresse.');
