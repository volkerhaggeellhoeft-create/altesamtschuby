/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Mailvorlagen im Kacheldesign der Oberfläche. Jede Vorlage liefert Betreff, Text- und HTML-Fassung,
// bei Terminen auch die Kalenderdatei.
import { G } from './gemeinde.js';
import { esc } from './html.js';
import { istNeuerVerein } from './antragsregeln.js';
import { einstellung } from './anmeldung.js';
import { terminLaden } from './termine.js';
import { icsFuerTermin, icsMehrere } from './kalender.js';
import { datumLang } from './zeit.js';
import { terminMaterial, materialText } from './material.js';

const basis = (env) => (env.BASIS_URL || '').replace(/\/+$/, '');
const hostVon = (env) => { try { return new URL(basis(env)).hostname; } catch { return 'raumverwaltung'; } };

async function terminDaten(env, termin) {
  const t = { ...(await terminLaden(env, termin.id)), ...(termin.ablehnungsgrund ? { ablehnungsgrund: termin.ablehnungsgrund } : {}) };
  t.material = materialText(await terminMaterial(env, termin.id));
  const g = await env.DB.prepare('SELECT * FROM gebaeude WHERE id = ?').bind(t.gebaeude_id).first();
  return { t, g };
}

// Nur Termine im Hauptgebäude heißen „im Alten Amt“. Bei anderen Gebäuden steht der Ort allein in der Kachel.
const istHauptgebaeude = (g) => [G.gebaeude, G.gebaeudeLang].includes(g.bezeichnung.trim());

function terminKachel(t, g, { mitKontakt = false, mitOeffentlich = true, mitMaterial = true } = {}) {
  return {
    ueberschrift: t.titel,
    zeilen: [
      ['Datum', datumLang(t.datum)],
      ['Uhrzeit', `${t.beginn} bis ${t.ende} Uhr`],
      ['Ort', `${t.raum_name}, ${g.bezeichnung}${g.strasse ? `, ${g.strasse}, ${g.plz} ${g.ort}` : ''}`],
      ...(t.verein_name ? [['Verein', t.verein_name]] : []),
      ...(mitOeffentlich ? [['Anzeige', t.oeffentlich ? 'öffentlich' : 'nicht öffentlich (nur „Gebucht“)']] : []),
      ...(t.material && mitMaterial ? [['Zusatzmaterial', t.material]] : []),
      ...(mitKontakt ? [['Kontakt', `${t.kontakt_name}, Telefon ${t.kontakt_telefon}, ${t.kontakt_email}`]] : []),
      ...(t.beschreibung && mitKontakt ? [['Beschreibung', t.beschreibung]] : []),
    ],
  };
}

const terminIcs = (env, t, g, abgesagt = false) => icsFuerTermin({ t, g, titel: t.titel, host: hostVon(env), abgesagt,
  beschreibung: [t.verein_name, t.beschreibung].filter(Boolean).join('\n'), url: basis(env) ? `${basis(env)}/termin/${t.id}` : '' });

// Liefert { betreff, titel, absaetze, kachel, knopf, nach, ics, antwortAn, abmeldeUrl }
async function serienAbsageIcs(env, sr, g) {
  const termine = (await env.DB.prepare(`SELECT * FROM termin WHERE serie_id = ? AND status = 'abgesagt' AND datum >= date('now') ORDER BY datum`).bind(sr.id).all()).results;
  return termine.length ? icsMehrere(termine.map((t) => ({ t, g, titel: t.titel, host: hostVon(env), abgesagt: true }))) : undefined;
}

export async function vorlage(env, n) {
  const name = (p) => (p ? `${p.vorname} ${p.nachname}` : '');
  switch (n.art) {
    case 'passwort_zuruecksetzen':
      return { betreff: 'Passwort zurücksetzen', titel: 'Passwort zurücksetzen',
        absaetze: [`Guten Tag ${name(n.person)},`, 'Sie haben einen Link zum Zurücksetzen Ihres Passworts angefordert. Der Link gilt 1 Stunde und nur einmal.'],
        knopf: { text: 'Neues Passwort festlegen', url: n.link },
        nach: ['Wenn Sie das nicht waren, können Sie diese Mail ignorieren. Ihr Passwort bleibt dann unverändert.'] };
    case 'erstes_passwort':
      return { betreff: `Ihr Zugang zur Raumverwaltung ${G.gebaeude}`, titel: 'Ihr Zugang ist eingerichtet',
        absaetze: [`Guten Tag ${name(n.person)},`, `für Sie wurde ein Zugang zur Raumverwaltung ${G.gebaeudeLang} eingerichtet.`],
        kachel: { ueberschrift: 'Ihre Zugangsdaten', zeilen: [['Zugangskennung', n.person.kennung]] },
        knopf: { text: 'Passwort festlegen', url: n.link },
        nach: ['Der Link gilt 48 Stunden und nur einmal. Danach melden Sie sich mit Ihrer Kennung und Ihrem Passwort an.'] };
    case 'registrierung_bestaetigen':
      return { betreff: 'Bitte bestätigen Sie Ihre E-Mail-Adresse', titel: 'E-Mail-Adresse bestätigen',
        absaetze: [`Guten Tag ${n.registrierung.vorname} ${n.registrierung.nachname},`, `vielen Dank für Ihren Antrag auf Raumbuchung ${G.imLang}. Bitte bestätigen Sie Ihre E-Mail-Adresse. Erst dann geht Ihr Antrag an die Gemeinde.`],
        knopf: { text: 'E-Mail-Adresse bestätigen', url: n.link },
        nach: ['Der Link gilt 48 Stunden. Wenn Sie keinen Antrag gestellt haben, ignorieren Sie diese Mail bitte.'] };
    case 'registrierung_schon_bekannt': {
      const anfang = [`Guten Tag ${name(n.person)},`, `mit dieser E-Mail-Adresse wurde gerade ein Zugang zur Raumverwaltung ${G.gebaeudeLang} beantragt.`];
      const ignorieren = 'Wenn Sie das nicht waren, können Sie diese Mail ignorieren. Es ändert sich nichts.';
      if (n.fall === 'konto') {
        return { betreff: 'Sie haben bereits einen Zugang', titel: 'Sie haben bereits einen Zugang',
          absaetze: [...anfang, 'Für diese Adresse gibt es schon ein Konto, deshalb haben wir keinen neuen Antrag angelegt. Melden Sie sich bitte mit Ihrer Zugangskennung oder Ihrer E-Mail-Adresse und Ihrem Passwort an.'],
          knopf: { text: 'Anmelden', url: `${basis(env)}/anmelden` },
          knopf2: { davor: 'Passwort vergessen? Dann können Sie hier ein neues festlegen.', text: 'Passwort zurücksetzen', url: `${basis(env)}/passwort-vergessen` },
          nach: [ignorieren] };
      }
      if (n.fall === 'antrag') {
        return { betreff: 'Ihr Antrag liegt der Gemeinde schon vor', titel: 'Ihr Antrag liegt der Gemeinde schon vor',
          absaetze: [...anfang, 'Für diese Adresse gibt es schon einen Antrag. Die Gemeinde hat noch nicht entschieden. Sie müssen nichts tun und bekommen eine E-Mail, sobald die Entscheidung gefallen ist. Einen zweiten Antrag haben wir nicht angelegt.'],
          nach: [ignorieren] };
      }
      return { betreff: 'Ihr Antrag auf einen Zugang', titel: 'Bitte wenden Sie sich an die Gemeinde',
        absaetze: [...anfang, `Diese Adresse ist bei uns schon bekannt, eine Anmeldung ist damit zurzeit aber nicht möglich. Wir haben keinen neuen Antrag angelegt. Bitte wenden Sie sich an die ${G.gemeinde}.`],
        nach: [ignorieren] };
    }
    case 'registrierung_neu':
    case 'registrierung_bewertet': {
      const r = n.registrierung;
      const neu = n.art === 'registrierung_neu';
      return { betreff: neu ? `Neue Registrierung: ${r.vorname} ${r.nachname}` : `Registrierung bewertet: ${r.vorname} ${r.nachname}`,
        titel: neu ? 'Neue Registrierung' : 'Bewertung durch das Gebäudemanagement',
        absaetze: [neu ? 'Eine neue Registrierung als Bucher wartet auf Ihre Entscheidung.'
          : `Das Gebäudemanagement hat die Registrierung bewertet: ${r.gm_entscheidung}. Ihre Entscheidung ist endgültig.`],
        kachel: { ueberschrift: `${r.vorname} ${r.nachname}`, zeilen: [[istNeuerVerein(r) ? 'Neuer Verein' : 'Verein', r.verein_name_frei || (r.verein_id ? 'aus der Vereinsliste' : 'kein Verein')], ['E-Mail', r.email], ...(r.zweck ? [['Veranstaltungsgrund', r.zweck]] : [])] },
        knopf: { text: 'Zur Freigabeseite', url: n.link } };
    }
    case 'registrierung_neuer_verein': { // an den Ortskulturring, mit Kontaktdaten, bewusst ohne Anschrift
      const r = n.registrierung;
      return { betreff: `Neuer Verein: ${r.verein_name_frei}`, titel: 'Ein neuer Verein beantragt einen Zugang',
        absaetze: ['Guten Tag,', `ein Verein, der noch nicht in der Vereinsliste steht, hat einen Zugang zur Raumverwaltung ${G.gebaeudeLang} beantragt.`],
        antwortAn: r.email,
        kachel: { ueberschrift: r.verein_name_frei, zeilen: [['Antrag von', `${r.vorname} ${r.nachname}`],
          ...(r.telefon_festnetz ? [['Festnetz', r.telefon_festnetz]] : []), ...(r.telefon_handy ? [['Handy', r.telefon_handy]] : []), ['E-Mail', r.email],
          ...(r.zweck ? [['Veranstaltungsgrund', r.zweck]] : [])] },
        nach: [`Über den Antrag entscheidet ${G.bm.nominativ}. Diese Mail dient nur zur Information, Sie müssen nichts tun. Wenn Sie auf diese Mail antworten, geht die Antwort an die antragstellende Person.`] };
    }
    case 'registrierung_angenommen':
      return { betreff: 'Ihre Registrierung ist angenommen', titel: 'Willkommen in der Raumverwaltung',
        absaetze: [`Guten Tag ${n.registrierung.vorname} ${n.registrierung.nachname},`, `Ihre Registrierung für die Raumbuchung ${G.imLang} ist angenommen. Ihr Zugang ist angelegt.`],
        kachel: { ueberschrift: 'Ihre Zugangsdaten', zeilen: [['Zugangskennung', n.kennung]] },
        knopf: { text: 'Passwort festlegen', url: n.link },
        nach: ['Der Link gilt 48 Stunden und nur einmal. Auf der Seite sehen Sie die Regeln für ein sicheres Passwort.'] };
    case 'registrierung_abgelehnt':
      return { betreff: 'Ihre Registrierung für die Raumbuchung', titel: 'Registrierung nicht angenommen',
        absaetze: [`Guten Tag ${n.registrierung.vorname} ${n.registrierung.nachname},`, `leider können wir Ihre Registrierung für die Raumbuchung ${G.imLang} nicht annehmen.`],
        kachel: { ueberschrift: 'Begründung', zeilen: [['', n.grund]] },
        nach: [`Bei Fragen wenden Sie sich bitte an die ${G.gemeinde}.`] };
    case 'anfrage_neu':
    case 'kollision_uebergeben':
    case 'termin_abgesagt': {
      const { t, g } = await terminDaten(env, n.termin);
      const texte = {
        anfrage_neu: ['Neue Raumanfrage', `Neue Raumanfrage: ${t.titel}`, 'Eine neue Raumanfrage wartet auf Freigabe.'],
        kollision_uebergeben: ['Kollision zur Entscheidung', `Kollision zur Entscheidung: ${t.titel}`, 'Das Gebäudemanagement hat Ihnen eine Anfrage mit Terminkollision zur Entscheidung übergeben.'],
        termin_abgesagt: ['Termin abgesagt', `Abgesagt: ${t.titel}`, 'Die buchende Person hat diesen freigegebenen Termin abgesagt. Der Raum ist wieder frei.'],
      }[n.art];
      return { betreff: texte[1], titel: texte[0], absaetze: [texte[2]], kachel: terminKachel(t, g, { mitKontakt: true }),
        ...(n.art !== 'termin_abgesagt' ? { knopf: { text: 'Zur Freigabeseite', url: n.link || `${basis(env)}/freigaben` } } : {}) };
    }
    case 'termin_freigegeben': {
      const { t, g } = await terminDaten(env, n.termin);
      return { betreff: `Freigegeben: ${t.titel} am ${datumLang(t.datum)}`, titel: 'Ihr Termin ist freigegeben',
        absaetze: [`Guten Tag ${name(n.person)},`, 'Ihre Raumanfrage ist freigegeben. Die Kalenderdatei im Anhang können Sie in Ihren Kalender übernehmen.'],
        kachel: terminKachel(t, g), knopf: { text: 'Termin ansehen', url: n.link || `${basis(env)}/termin/${t.id}` },
        ics: terminIcs(env, t, g) };
    }
    case 'termin_abgelehnt': {
      const { t, g } = await terminDaten(env, n.termin);
      return { betreff: `Abgelehnt: ${t.titel} am ${datumLang(t.datum)}`, titel: 'Ihre Anfrage wurde abgelehnt',
        absaetze: [`Guten Tag ${name(n.person)},`, 'leider kann Ihre Raumanfrage nicht freigegeben werden.'],
        kachel: { ...terminKachel(t, g), zeilen: [...terminKachel(t, g).zeilen, ['Begründung', t.ablehnungsgrund]] },
        knopf: { text: 'Andere Zeit anfragen', url: `${basis(env)}/buchen` } };
    }
    case 'serie_angelegt':
    case 'serie_abgesagt': {
      const sr = await env.DB.prepare(`SELECT s.*, r.bezeichnung AS raum_name, r.gebaeude_id, v.name AS verein_name FROM serie s JOIN raum r ON r.id = s.raum_id
        LEFT JOIN verein v ON v.id = s.verein_id WHERE s.id = ?`).bind(n.serie.id).first();
      const g = await env.DB.prepare('SELECT * FROM gebaeude WHERE id = ?').bind(sr.gebaeude_id).first();
      const ort = `${sr.raum_name}, ${g.bezeichnung}`;
      if (n.art === 'serie_abgesagt') {
        return { betreff: `Serie abgesagt: ${sr.titel}`, titel: 'Serientermin abgesagt',
          absaetze: [`Guten Tag ${name(n.person)},`, `die Gemeinde hat die Serie „${sr.titel}“ abgesagt. ${n.anzahl} kommende Termine finden nicht statt.`],
          kachel: { ueberschrift: sr.titel, zeilen: [['Uhrzeit', `${sr.beginn} bis ${sr.ende} Uhr`], ['Ort', ort]] },
          nach: ['Bei Fragen wenden Sie sich bitte an das Gebäudemanagement. Die Kalenderdatei im Anhang entfernt die Termine aus Ihrem Kalender.'],
          ics: await serienAbsageIcs(env, sr, g) };
      }
      const termine = (await env.DB.prepare(`SELECT t.*, ? AS raum_name FROM termin t WHERE t.serie_id = ? AND t.status = 'belegt' ORDER BY t.datum`).bind(sr.raum_name, sr.id).all()).results;
      return { betreff: `Serientermin eingetragen: ${sr.titel}`, titel: 'Ihr Serientermin ist eingetragen',
        absaetze: [`Guten Tag ${name(n.person)},`, `die Gemeinde hat für Sie den Serientermin „${sr.titel}“ eingetragen. Sie sind die Ansprechperson. Die Kalenderdatei im Anhang enthält alle ${termine.length} Termine.`],
        kachel: { ueberschrift: sr.titel, zeilen: [['Uhrzeit', `${sr.beginn} bis ${sr.ende} Uhr`], ['Ort', ort], ...(sr.verein_name ? [['Verein', sr.verein_name]] : []),
          ['Termine', termine.map((t) => datumLang(t.datum)).join('; ')]] },
        knopf: { text: 'Meine Termine', url: `${basis(env)}/meine-termine` },
        nach: ['Wird ein Tag nicht gebraucht, sagen Sie ihn bitte unter „Meine Termine“ ab. Dann ist der Raum für andere frei.'],
        ics: termine.length ? icsMehrere(termine.map((t) => ({ t, g, titel: t.titel, host: hostVon(env), beschreibung: sr.verein_name || '' }))) : undefined };
    }
    case 'termin_verlegt':
    case 'catering_verlegt': {
      const { t, g } = await terminDaten(env, n.termin);
      const a = n.alt;
      const vorher = ['Bisher', `${datumLang(a.datum)}, ${a.beginn} bis ${a.ende} Uhr, ${a.raum_name}`];
      if (n.art === 'catering_verlegt') {
        const k = n.kontakt;
        const kachel = terminKachel(t, g, { mitKontakt: true, mitOeffentlich: false, mitMaterial: false });
        return { betreff: `Verlegt: ${t.titel}, jetzt am ${datumLang(t.datum)}`, titel: 'Veranstaltung verlegt',
          absaetze: [`Guten Tag ${k.name || k.firma},`, 'die Veranstaltung, für die Sie eine Catering-Anfrage erhalten haben, findet zu einer anderen Zeit statt. Bitte stimmen Sie sich bei Bedarf direkt mit der anfragenden Person ab.'],
          kachel: { ...kachel, zeilen: [...kachel.zeilen, vorher] }, antwortAn: t.kontakt_email,
          nach: ['Sie können direkt auf diese Mail antworten. Die Antwort geht an die anfragende Person.'], ics: terminIcs(env, t, g) };
      }
      const kachel = terminKachel(t, g, { mitOeffentlich: false });
      return { betreff: `Verlegt: ${t.titel}, jetzt am ${datumLang(t.datum)}`, titel: n.wunsch ? 'Ihre Verlegung ist freigegeben' : 'Ihr Termin wurde verlegt',
        absaetze: [`Guten Tag ${name(n.person)},`, n.wunsch
          ? 'die Gemeinde hat Ihren Verlegungswunsch freigegeben. Ihr Termin findet jetzt zu dieser Zeit statt.'
          : 'die Gemeinde hat Ihren Termin verlegt. Er findet jetzt zu dieser Zeit statt.'],
        kachel: { ...kachel, zeilen: [...kachel.zeilen, vorher] },
        knopf: { text: 'Meine Termine', url: `${basis(env)}/meine-termine` },
        nach: ['Die Kalenderdatei im Anhang aktualisiert den Eintrag in Ihrem Kalender.'], ics: terminIcs(env, t, g) };
    }
    case 'verlegung_neu':
    case 'verlegung_abgelehnt': {
      const { t, g } = await terminDaten(env, n.termin);
      const z = n.ziel;
      const kachel = terminKachel(t, g, { mitOeffentlich: false });
      const gewuenscht = ['Gewünscht', `${datumLang(z.datum)}, ${z.beginn} bis ${z.ende} Uhr, ${z.raum_name}`];
      if (n.art === 'verlegung_neu') {
        return { betreff: `Verlegungswunsch: ${t.titel}`, titel: 'Neuer Verlegungswunsch',
          absaetze: [`Guten Tag ${name(n.person)},`, `${t.kontakt_name} möchte diesen freigegebenen Termin verlegen. Bis zur Entscheidung bleibt der bisherige Termin gültig.`],
          kachel: { ...kachel, zeilen: [...kachel.zeilen, gewuenscht, ...(z.nachricht ? [['Nachricht', z.nachricht]] : [])] },
          knopf: { text: 'Zur Freigabeseite', url: `${basis(env)}/freigaben` } };
      }
      return { betreff: `Verlegung abgelehnt: ${t.titel}`, titel: 'Ihr Verlegungswunsch wurde abgelehnt',
        absaetze: [`Guten Tag ${name(n.person)},`, 'leider kann Ihr Termin nicht verlegt werden. Ihr bisheriger Termin bleibt bestehen.'],
        kachel: { ...kachel, zeilen: [...kachel.zeilen, gewuenscht, ['Begründung', n.grund]] },
        knopf: { text: 'Meine Termine', url: `${basis(env)}/meine-termine` } };
    }
    case 'termin_gesperrt': {
      const { t, g } = await terminDaten(env, n.termin);
      return { betreff: `Abgesagt: ${t.titel} am ${datumLang(t.datum)}`, titel: 'Ihr Termin muss leider ausfallen',
        absaetze: [`Guten Tag ${name(n.person)},`, `die Gemeinde musste den Raum für diese Zeit sperren. Ihr Termin ist deshalb abgesagt.${n.grund ? ` ${n.grund}` : ''}`],
        kachel: terminKachel(t, g, { mitOeffentlich: false }),
        knopf: { text: 'Andere Zeit anfragen', url: `${basis(env)}/buchen` },
        nach: ['Wir bitten um Verständnis. Bei Fragen wenden Sie sich bitte an das Gebäudemanagement.'],
        ics: terminIcs(env, t, g, true) };
    }
    case 'serientermin_abgesagt': {
      const { t, g } = await terminDaten(env, n.termin);
      return { betreff: `Abgesagt: ${t.titel} am ${datumLang(t.datum)}`, titel: 'Ein Termin Ihrer Serie fällt aus',
        absaetze: [`Guten Tag ${name(n.person)},`, 'die Gemeinde hat diesen einzelnen Termin Ihrer Serie abgesagt. Die übrigen Termine bleiben bestehen.'],
        kachel: terminKachel(t, g, { mitOeffentlich: false }), ics: terminIcs(env, t, g, true) };
    }
    case 'veranstaltung_entfernt': {
      const x = n.veranstaltung;
      return { betreff: `Entfernt: ${x.titel} am ${datumLang(x.datum)}`, titel: 'Ihre Veranstaltung wurde entfernt',
        absaetze: [`Guten Tag ${name(n.person)},`, 'die Gemeinde hat diese Veranstaltung aus der Veranstaltungsübersicht entfernt.'],
        kachel: { ueberschrift: x.titel, zeilen: [['Datum', datumLang(x.datum)], ['Beginn', `${x.beginn} Uhr`], ['Ort', x.ort], ['Verein', x.verein_name], ['Begründung', n.grund]] } };
    }
    case 'termin_erinnerung': {
      const { t, g } = await terminDaten(env, n.termin);
      return { betreff: `Erinnerung: ${t.titel} am ${datumLang(t.datum)}`, titel: 'Erinnerung an Ihren Termin',
        absaetze: [`Guten Tag ${name(n.person)},`, `wir erinnern Sie an Ihren Termin${istHauptgebaeude(g) ? ` ${G.im}` : ''}.`],
        kachel: terminKachel(t, g), knopf: { text: 'Termin ansehen', url: `${basis(env)}/termin/${t.id}` },
        nach: ['Falls Sie den Raum nicht mehr brauchen, sagen Sie den Termin bitte unter „Meine Termine“ ab.'], ics: terminIcs(env, t, g) };
    }
    case 'catering_anfrage':
    case 'catering_kopie':
    case 'catering_absage': {
      const { t, g } = await terminDaten(env, n.termin);
      const k = n.kontakt;
      const kachel = terminKachel(t, g, { mitKontakt: true, mitOeffentlich: false, mitMaterial: false });
      if (n.art === 'catering_kopie') {
        return { betreff: `Kopie: Catering-Anfrage an ${k.firma || k.name}`, titel: 'Kopie Ihrer Catering-Anfrage',
          absaetze: [`Guten Tag ${t.kontakt_name},`, `diese Anfrage haben wir nach der Freigabe Ihres Termins an ${k.firma || k.name} geschickt. Der Anbieter meldet sich direkt bei Ihnen.`],
          kachel, nach: [`Kontakt des Anbieters: ${[k.name, k.telefon, k.email].filter(Boolean).join(', ')}`] };
      }
      const absage = n.art === 'catering_absage';
      return { betreff: `${absage ? 'Abgesagt' : 'Catering-Anfrage'}: ${t.titel} am ${datumLang(t.datum)}`,
        titel: absage ? 'Veranstaltung abgesagt' : 'Anfrage für Catering',
        absaetze: [`Guten Tag ${k.name || k.firma},`, absage
          ? 'die Veranstaltung, für die Sie eine Catering-Anfrage erhalten haben, ist abgesagt.'
          : `für eine Veranstaltung${istHauptgebaeude(g) ? ` ${G.imLang}` : ''} wird Catering angefragt. Bitte nehmen Sie direkt Kontakt mit der anfragenden Person auf, um Umfang und Preis abzusprechen.`],
        kachel, antwortAn: t.kontakt_email, nach: absage ? [] : ['Sie können direkt auf diese Mail antworten. Die Antwort geht an die anfragende Person.'],
        ics: terminIcs(env, t, g, absage) };
    }
    case 'material_heute': {
      const termine = [];
      for (const x of n.posten) {
        const t = termine.find((y) => y.id === x.id) || (termine.push({ ...x, liste: [] }), termine[termine.length - 1]);
        t.liste.push(`${x.anzahl} × ${x.material}`);
      }
      return { betreff: `Heute bereitstellen: Zusatzmaterial für ${termine.length} ${termine.length === 1 ? 'Termin' : 'Termine'}`, titel: 'Zusatzmaterial für heute',
        absaetze: [`Guten Tag ${name(n.person)},`, `für heute, ${datumLang(n.datum)}, ist dieses Zusatzmaterial gebucht:`],
        kachel: { ueberschrift: 'Bereitstellen', zeilen: termine.map((t) => [`${t.beginn}–${t.ende} Uhr, ${t.raum_name}`, `${t.titel} (${t.kontakt_name}): ${t.liste.join(', ')}`]) },
        knopf: { text: 'Zur Übersicht', url: `${basis(env)}/` } };
    }
    case 'erinnerung_offen':
      return { betreff: `${n.anfragen.length} offene ${n.anfragen.length === 1 ? 'Anfrage' : 'Anfragen'} warten auf Freigabe`, titel: 'Offene Anfragen',
        absaetze: [`Diese Anfragen sind seit mehr als ${n.tage} ${n.tage === 1 ? 'Tag' : 'Tagen'} offen:`],
        kachel: { ueberschrift: 'Offene Anfragen', zeilen: n.anfragen.map((t) => [datumLang(t.datum), `${t.beginn}–${t.ende} Uhr, ${t.titel} (${t.raum_name})`]) },
        knopf: { text: 'Zur Freigabeseite', url: `${basis(env)}/freigaben` } };
    case 'newsletter_bestaetigen':
      return { betreff: 'Bitte bestätigen Sie Ihre Anmeldung zum Newsletter', titel: 'Newsletter bestätigen',
        absaetze: ['Guten Tag,', `Sie möchten über neue Veranstaltungen ${G.in} informiert werden. Bitte bestätigen Sie Ihre Anmeldung.`],
        knopf: { text: 'Anmeldung bestätigen', url: n.link },
        nach: ['Der Link gilt 48 Stunden. Wenn Sie sich nicht angemeldet haben, ignorieren Sie diese Mail bitte. Ihre Adresse wird dann gelöscht.'] };
    case 'newsletter_schon_angemeldet':
      return { betreff: 'Sie sind bereits für den Newsletter angemeldet', titel: 'Sie sind bereits angemeldet',
        absaetze: ['Guten Tag,', 'diese E-Mail-Adresse wurde gerade noch einmal für den Newsletter eingetragen. Sie ist schon angemeldet, Sie müssen nichts tun. Den Newsletter bekommen Sie weiterhin nur einmal.'],
        knopf: { text: 'Alle Veranstaltungen ansehen', url: `${basis(env)}/veranstaltungen` },
        nach: ['Möchten Sie keine Mails mehr bekommen? Dann nutzen Sie den Link „Newsletter abbestellen“ am Ende dieser Mail.'],
        abmeldeUrl: n.abmeldeUrl };
    case 'newsletter_abbestellen':
      return { betreff: 'Newsletter abbestellen', titel: 'Newsletter abbestellen',
        absaetze: ['Guten Tag,', `Sie möchten den Newsletter mit neuen Veranstaltungen ${G.in} nicht mehr bekommen. Mit diesem Link tragen Sie sich aus. Ihre E-Mail-Adresse wird dann gelöscht.`],
        knopf: { text: 'Newsletter abbestellen', url: n.link },
        nach: ['Wenn Sie das nicht waren, ignorieren Sie diese Mail bitte. Es ändert sich dann nichts.'] };
    case 'newsletter_neu':
      return { betreff: n.termine.length === 1 ? `Neu ${G.in}: ${n.termine[0].titel}` : `${n.termine.length} neue Veranstaltungen ${G.in}`,
        titel: `Neue Veranstaltungen ${G.in}`,
        absaetze: ['Guten Tag,', 'diese Veranstaltungen sind neu in der Veranstaltungsübersicht:'],
        kachel: { ueberschrift: 'Neue Veranstaltungen', zeilen: n.termine.map((t) => [datumLang(t.datum), `${t.beginn} Uhr: ${t.titel}${t.verein_name ? ` (${t.verein_name})` : ''}, ${t.raum_name}`]) },
        knopf: { text: 'Alle Veranstaltungen ansehen', url: `${basis(env)}/veranstaltungen` },
        nach: ['Sie bekommen diese Mail, weil Sie den Newsletter abonniert haben.'],
        abmeldeUrl: n.abmeldeUrl };
    default:
      throw new Error(`Unbekannte Mailvorlage: ${n.art}`);
  }
}

// ---------- Darstellung ----------

export async function darstellen(env, v) {
  const anbieter = await einstellung(env, 'impressum_anbieter', G.gemeinde);
  const b = basis(env);
  const p = (s) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.5;color:#141414">${esc(s)}</p>`;
  const kachel = v.kachel ? `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px;background:#F6F7F2;border-radius:12px;border-left:5px solid #8FAE97">
      <tr><td style="padding:16px 18px">
        <div style="font-family:'Fira Sans Condensed',Arial,sans-serif;font-weight:700;font-size:20px;color:#141414;margin-bottom:8px">${esc(v.kachel.ueberschrift)}</div>
        <table role="presentation" cellpadding="0" cellspacing="0" style="font-size:15px;line-height:1.5;color:#141414">
          ${v.kachel.zeilen.map(([k, w]) => `<tr>${k ? `<td style="padding:2px 16px 2px 0;color:#3F4A3F;font-weight:700;vertical-align:top;white-space:nowrap">${esc(k)}</td>` : ''}<td style="padding:2px 0;vertical-align:top" ${k ? '' : 'colspan="2"'}>${esc(w)}</td></tr>`).join('')}
        </table></td></tr></table>` : '';
  const knopf = v.knopf?.url ? `
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 20px"><tr><td style="background:#4C7358;border-radius:24px">
      <a href="${esc(v.knopf.url)}" style="display:inline-block;padding:13px 26px;font-weight:700;font-size:16px;color:#FFFFFF;text-decoration:none">${esc(v.knopf.text)}</a>
    </td></tr></table>` : '';
  // Zweiter Knopf, zurückhaltender: weiß mit grünem Rand
  const knopf2 = v.knopf2?.url ? `${p(v.knopf2.davor)}
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 20px"><tr><td style="background:#FFFFFF;border:2px solid #4C7358;border-radius:24px">
      <a href="${esc(v.knopf2.url)}" style="display:inline-block;padding:11px 24px;font-weight:700;font-size:16px;color:#35593F;text-decoration:none">${esc(v.knopf2.text)}</a>
    </td></tr></table>` : '';
  const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(v.betreff)}</title></head>
<body style="margin:0;padding:0;background:#F6F7F2;font-family:'Atkinson Hyperlegible',Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F7F2"><tr><td align="center" style="padding:24px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border-radius:14px;border-top:5px solid #4C7358">
    <tr><td style="padding:22px 28px 8px">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        ${b ? `<td style="padding-right:12px"><img src="${esc(b)}/wappen.png" width="40" height="44" alt="Wappen der ${esc(G.gemeinde)}" style="display:block"></td>` : ''}
        <td><div style="font-family:'Fira Sans Condensed',Arial,sans-serif;font-weight:700;font-size:18px;letter-spacing:.02em;text-transform:uppercase;color:#141414">${esc(G.gebaeudeLang)}</div>
          <div style="font-size:13px;color:#3F4A3F">Raumverwaltung der ${esc(G.gemeinde)}</div></td></tr></table>
    </td></tr>
    <tr><td style="padding:12px 28px 8px">
      <h1 style="font-family:'Fira Sans Condensed',Arial,sans-serif;font-size:26px;line-height:1.2;margin:0 0 16px;color:#141414">${esc(v.titel)}</h1>
      ${(v.absaetze || []).map(p).join('')}${kachel}${knopf}${knopf2}${(v.nach || []).map(p).join('')}
    </td></tr>
    <tr><td style="padding:16px 28px 22px;border-top:1px solid #E3E6DF;font-size:13px;line-height:1.5;color:#3F4A3F">
      ${esc(anbieter)}${v.abmeldeUrl ? `<br><a href="${esc(v.abmeldeUrl)}" style="color:#35593F">Newsletter abbestellen</a>` : ''}
    </td></tr>
  </table></td></tr></table></body></html>`;

  const text = [
    `${G.gebaeudeLang.toUpperCase()} – Raumverwaltung der ${G.gemeinde}`, '', v.titel.toUpperCase(), '',
    ...(v.absaetze || []).flatMap((a) => [a, '']),
    ...(v.kachel ? [v.kachel.ueberschrift, ...v.kachel.zeilen.map(([k, w]) => (k ? `${k}: ${w}` : w)), ''] : []),
    ...(v.knopf?.url ? [`${v.knopf.text}: ${v.knopf.url}`, ''] : []),
    ...(v.knopf2?.url ? [v.knopf2.davor, `${v.knopf2.text}: ${v.knopf2.url}`, ''] : []),
    ...(v.nach || []).flatMap((a) => [a, '']),
    '--', anbieter, ...(v.abmeldeUrl ? [`Newsletter abbestellen: ${v.abmeldeUrl}`] : []),
  ].join('\n');
  return { html, text };
}
