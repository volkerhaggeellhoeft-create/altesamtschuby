/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Regeln für „Zugang beantragen“: Pflichtfelder und Umgang mit neuen Vereinen.
// Die Werte stehen in der Tabelle einstellung und werden im Pflegetool geändert.

export const REGEL_MAIL = 'antrag_neuer_verein_mail';
// Reihenfolge im Pflegetool. Alle außer der Mailadresse sind Ja/Nein-Werte (1/0).
export const REGEL_SCHLUESSEL = ['antrag_telefon_pflicht', 'antrag_grund_pflicht', 'antrag_verein_pflicht',
  'antrag_neuer_verein_erlaubt', 'antrag_neuer_verein_nur_bm', REGEL_MAIL];

export async function antragsregeln(env) {
  const zeilen = (await env.DB.prepare(`SELECT schluessel, wert FROM einstellung WHERE schluessel LIKE 'antrag\\_%' ESCAPE '\\'`).all()).results;
  const w = Object.fromEntries(zeilen.map((z) => [z.schluessel, z.wert]));
  const ja = (k) => (w[k] ?? '1') === '1';
  return {
    telefonPflicht: ja('antrag_telefon_pflicht'), grundPflicht: ja('antrag_grund_pflicht'), vereinPflicht: ja('antrag_verein_pflicht'),
    neuerVereinErlaubt: ja('antrag_neuer_verein_erlaubt'), neuerVereinNurBm: ja('antrag_neuer_verein_nur_bm'), okrMail: w[REGEL_MAIL] || '',
  };
}

// Ein Antrag für einen Verein, der nicht in der Vereinsliste steht
export const istNeuerVerein = (registrierung) => !registrierung.verein_id && !!registrierung.verein_name_frei;
