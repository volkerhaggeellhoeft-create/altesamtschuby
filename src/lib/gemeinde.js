/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Namen und Bezeichnungen der Gemeinde für alle Texte auf Seiten, in Mails und in der Handy-App.
// Die Werte stehen in der Tabelle einstellung und werden im Pflegetool unter „Einstellungen und Texte“ geändert.
// Fehlt ein Eintrag (z. B. Migration 0015 noch nicht ausgeführt), gilt der Wert für Schuby.

// Reihenfolge im Pflegetool. standard = Wert für Schuby, max = höchste Zeichenzahl
export const GEMEINDE_FELDER = [
  { name: 'gemeinde_app_name', standard: 'Treffpunkt Schuby', pflicht: true, max: 40, gruppe: 'Name der Anwendung', label: 'Name der Anwendung',
    hilfe: 'Steht oben auf jeder Seite und in der Handy-App. Bereits installierte Apps auf dem iPhone zeigen den neuen Namen erst nach einer Neuinstallation.' },
  { name: 'gemeinde_app_kurzname', standard: 'Treffpunkt', pflicht: true, max: 12, label: 'Kurzname für das Handy', hilfe: 'Steht unter dem App-Symbol, höchstens 12 Zeichen.' },
  { name: 'gemeinde_name', standard: 'Gemeinde Schuby', pflicht: true, max: 60, gruppe: 'Gemeinde und Ort', label: 'Name der Gemeinde',
    hilfe: 'Mit „Gemeinde“ oder „Stadt“ davor, z. B. „Gemeinde Schuby“. Ergibt „Raumverwaltung der …“. Die Anschrift für das Impressum steht weiter unten.' },
  { name: 'gemeinde_ort', standard: 'Schuby', pflicht: true, max: 40, label: 'Ortsname' },
  { name: 'gemeinde_in', standard: 'in Schuby', pflicht: true, max: 50, label: 'Ort im Satz: „Veranstaltungen …“', hilfe: 'z. B. „in Schuby“ oder „auf Fehmarn“' },
  { name: 'gemeinde_aus', standard: 'aus Schuby', pflicht: true, max: 50, label: 'Ort im Satz: „Vereine …“', hilfe: 'z. B. „aus Schuby“ oder „von Fehmarn“' },
  { name: 'gemeinde_gebaeude', standard: 'Altes Amt', pflicht: true, max: 50, gruppe: 'Hauptgebäude', label: 'Name des Hauptgebäudes ohne Ortsnamen',
    hilfe: 'Der Ortsname wird in Mails ergänzt, z. B. „Altes Amt Schuby“. Das Gebäude selbst pflegen Sie unter „Gebäude“.' },
  { name: 'gemeinde_im_gebaeude', standard: 'im Alten Amt', pflicht: true, max: 60, label: 'Hauptgebäude im Satz: „Was ist los …?“', hilfe: 'z. B. „im Alten Amt“ oder „in der Mühle“' },
  { name: 'gemeinde_untertitel', standard: 'Bürgerhaus der Gemeinde Schuby', max: 80, label: 'Kleine Zeile auf der Startseite', hilfe: 'Freiwillig' },
  { name: 'gemeinde_amt', standard: 'Bürgermeisterin', pflicht: true, max: 40, gruppe: 'Wer entscheidet endgültig?', label: 'Amtsbezeichnung',
    hilfe: 'z. B. „Bürgermeisterin“, „Bürgermeister“ oder „Amtsleitung“' },
  { name: 'gemeinde_amt_artikel', standard: 'die', pflicht: true, auswahl: ['die', 'der'], label: 'Artikel zur Amtsbezeichnung', hilfe: '„die Bürgermeisterin“ oder „der Bürgermeister“' },
  { name: 'gemeinde_verband', standard: 'Ortskulturring Schuby', max: 80, gruppe: 'Dachverband der Vereine', label: 'Name des Dachverbands',
    hilfe: 'Bekommt eine Mail, wenn ein neuer Verein einen Zugang beantragt. Dafür muss unter „Regeln für ‚Zugang beantragen‘“ eine E-Mail-Adresse stehen. Ohne Dachverband den Namen und diese E-Mail-Adresse leer lassen.' },
  { name: 'gemeinde_verband_artikel', standard: 'der', pflicht: true, auswahl: ['der', 'die', 'das'], label: 'Artikel zum Dachverband' },
];
export const GEMEINDE_SCHLUESSEL = GEMEINDE_FELDER.map((f) => f.name);

const gross = (s) => s.slice(0, 1).toUpperCase() + s.slice(1);

// Aus den Einstellungen alle Formen bilden, die in den Texten vorkommen
function formen(w) {
  const weiblich = w.gemeinde_amt_artikel !== 'der', amt = w.gemeinde_amt;
  const verband = w.gemeinde_verband || 'Dachverband der Vereine', artikel = w.gemeinde_verband ? w.gemeinde_verband_artikel : 'der';
  return {
    name: w.gemeinde_app_name, kurzname: w.gemeinde_app_kurzname, gemeinde: w.gemeinde_name, ort: w.gemeinde_ort, in: w.gemeinde_in, aus: w.gemeinde_aus,
    gebaeude: w.gemeinde_gebaeude, gebaeudeLang: `${w.gemeinde_gebaeude} ${w.gemeinde_ort}`,
    im: w.gemeinde_im_gebaeude, imLang: `${w.gemeinde_im_gebaeude} ${w.gemeinde_ort}`, untertitel: w.gemeinde_untertitel,
    // Endentscheidung (Rolle buergermeister)
    bm: {
      titel: amt, nominativ: `${weiblich ? 'die' : 'der'} ${amt}`, Nominativ: `${weiblich ? 'Die' : 'Der'} ${amt}`,
      dativ: `${weiblich ? 'der' : 'dem'} ${amt}`, akkusativ: `${weiblich ? 'die' : 'den'} ${amt}`,
      bei: `${weiblich ? 'bei der' : 'beim'} ${amt}`, Pronomen: weiblich ? 'Sie' : 'Er',
    },
    // Dachverband der Vereine
    dv: { name: verband, Nominativ: `${gross(artikel)} ${verband}`, akkusativ: `${artikel === 'der' ? 'den' : artikel} ${verband}` },
  };
}

const STANDARD = Object.fromEntries(GEMEINDE_FELDER.map((f) => [f.name, f.standard]));

// Aktuelle Werte. Nur innerhalb von Funktionen lesen, nicht beim Laden eines Moduls.
export const G = formen(STANDARD);

// Zu Beginn jedes Aufrufs und jedes zeitgesteuerten Laufs
export async function gemeindeLaden(env) {
  const zeilen = (await env.DB.prepare(`SELECT schluessel, wert FROM einstellung WHERE schluessel LIKE 'gemeinde\\_%' ESCAPE '\\'`).all()).results;
  const w = { ...STANDARD };
  for (const f of GEMEINDE_FELDER) {
    const z = zeilen.find((x) => x.schluessel === f.name);
    if (z && (z.wert || !f.pflicht)) w[f.name] = z.wert;
  }
  Object.assign(G, formen(w));
}

// Prüft die Eingaben aus dem Pflegetool. Liefert { werte, fehler } mit fehler je Feld.
export function gemeindePruefen(form) {
  const werte = {}, fehler = {};
  for (const f of GEMEINDE_FELDER) {
    if (!form.has(f.name)) continue;
    const wert = String(form.get(f.name)).replace(/[\x00-\x1f\x7f]+/g, ' ').replace(/\s+/g, ' ').trim();
    werte[f.name] = wert;
    if (f.pflicht && !wert) fehler[f.name] = 'Bitte ausfüllen.';
    else if (f.max && wert.length > f.max) fehler[f.name] = `Höchstens ${f.max} Zeichen.`;
    else if (f.auswahl && !f.auswahl.includes(wert)) fehler[f.name] = 'Bitte auswählen.';
  }
  return { werte, fehler };
}
