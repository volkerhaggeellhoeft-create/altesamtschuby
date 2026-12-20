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
import { esc } from './html.js';
import { einstellung } from './anmeldung.js';
import { terminLaden } from './termine.js';
import { icsFuerTermin } from './kalender.js';
import { datumLang } from './zeit.js';

const basis = (env) => (env.BASIS_URL || '').replace(/\/+$/, '');
const hostVon = (env) => { try { return new URL(basis(env)).hostname; } catch { return 'raumverwaltung'; } };

async function terminDaten(env, termin) {
  const t = { ...(await terminLaden(env, termin.id)), ...(termin.ablehnungsgrund ? { ablehnungsgrund: termin.ablehnungsgrund } : {}) };
  const g = await env.DB.prepare('SELECT * FROM gebaeude WHERE id = ?').bind(t.gebaeude_id).first();
  return { t, g };
}

function terminKachel(t, g, { mitKontakt = false, mitOeffentlich = true } = {}) {
  return {
    ueberschrift: t.titel,
    zeilen: [
      ['Datum', datumLang(t.datum)],
      ['Uhrzeit', `${t.beginn} bis ${t.ende} Uhr`],
      ['Ort', `${t.raum_name}, ${g.bezeichnung}${g.strasse ? `, ${g.strasse}, ${g.plz} ${g.ort}` : ''}`],
      ...(t.verein_name ? [['Verein', t.verein_name]] : []),
      ...(mitOeffentlich ? [['Anzeige', t.oeffentlich ? 'öffentlich' : 'nicht öffentlich (nur „Gebucht“)']] : []),
      ...(mitKontakt ? [['Kontakt', `${t.kontakt_name}, Telefon ${t.kontakt_telefon}, ${t.kontakt_email}`]] : []),
      ...(t.beschreibung && mitKontakt ? [['Beschreibung', t.beschreibung]] : []),
    ],
  };
}

const terminIcs = (env, t, g, abgesagt = false) => icsFuerTermin({ t, g, titel: t.titel, host: hostVon(env), abgesagt,
  beschreibung: [t.verein_name, t.beschreibung].filter(Boolean).join('\n'), url: basis(env) ? `${basis(env)}/termin/${t.id}` : '' });

// Liefert { betreff, titel, absaetze, kachel, knopf, nach, ics, antwortAn, abmeldeUrl }
export async function vorlage(env, n) {
  const name = (p) => (p ? `${p.vorname} ${p.nachname}` : '');
  switch (n.art) {
    case 'passwort_zuruecksetzen':
      return { betreff: 'Passwort zurücksetzen', titel: 'Passwort zurücksetzen',
        absaetze: [`Guten Tag ${name(n.person)},`, 'Sie haben einen Link zum Zurücksetzen Ihres Passworts angefordert. Der Link gilt 1 Stunde und nur einmal.'],
        knopf: { text: 'Neues Passwort festlegen', url: n.link },
        nach: ['Wenn Sie das nicht waren, können Sie diese Mail ignorieren. Ihr Passwort bleibt dann unverändert.'] };
    case 'erstes_passwort':
      return { betreff: 'Ihr Zugang zur Raumverwaltung Altes Amt', titel: 'Ihr Zugang ist eingerichtet',
        absaetze: [`Guten Tag ${name(n.person)},`, 'für Sie wurde ein Zugang zur Raumverwaltung Altes Amt Schuby eingerichtet.'],
        kachel: { ueberschrift: 'Ihre Zugangsdaten', zeilen: [['Zugangskennung', n.person.kennung]] },
        knopf: { text: 'Passwort festlegen', url: n.link },
        nach: ['Der Link gilt 48 Stunden und nur einmal. Danach melden Sie sich mit Ihrer Kennung und Ihrem Passwort an.'] };
    case 'registrierung_bestaetigen':
      return { betreff: 'Bitte bestätigen Sie Ihre E-Mail-Adresse', titel: 'E-Mail-Adresse bestätigen',
        absaetze: [`Guten Tag ${n.registrierung.vorname} ${n.registrierung.nachname},`, 'vielen Dank für Ihren Antrag auf Raumbuchung im Alten Amt Schuby. Bitte bestätigen Sie Ihre E-Mail-Adresse. Erst dann geht Ihr Antrag an das Gebäudemanagement und die Bürgermeisterin.'],
        knopf: { text: 'E-Mail-Adresse bestätigen', url: n.link },
        nach: ['Der Link gilt 48 Stunden. Wenn Sie keinen Antrag gestellt haben, ignorieren Sie diese Mail bitte.'] };
    case 'registrierung_neu':
    case 'registrierung_bewertet': {
      const r = n.registrierung;
      const neu = n.art === 'registrierung_neu';
      return { betreff: neu ? `Neue Registrierung: ${r.vorname} ${r.nachname}` : `Registrierung bewertet: ${r.vorname} ${r.nachname}`,
        titel: neu ? 'Neue Registrierung' : 'Bewertung durch das Gebäudemanagement',
        absaetze: [neu ? 'Eine neue Registrierung als Bucher wartet auf Ihre Entscheidung.'
          : `Das Gebäudemanagement hat die Registrierung bewertet: ${r.gm_entscheidung}. Ihre Entscheidung ist endgültig.`],
        kachel: { ueberschrift: `${r.vorname} ${r.nachname}`, zeilen: [['Verein', r.verein_name_frei || (r.verein_id ? 'aus der Vereinsliste' : 'kein Verein')], ['E-Mail', r.email], ...(r.zweck ? [['Zweck', r.zweck]] : [])] },
        knopf: { text: 'Zur Freigabeseite', url: n.link } };
    }
    case 'registrierung_angenommen':
      return { betreff: 'Ihre Registrierung ist angenommen', titel: 'Willkommen in der Raumverwaltung',
        absaetze: [`Guten Tag ${n.registrierung.vorname} ${n.registrierung.nachname},`, 'Ihre Registrierung für die Raumbuchung im Alten Amt Schuby ist angenommen. Ihr Zugang ist angelegt.'],
        kachel: { ueberschrift: 'Ihre Zugangsdaten', zeilen: [['Zugangskennung', n.kennung]] },
        knopf: { text: 'Passwort festlegen', url: n.link },
        nach: ['Der Link gilt 48 Stunden und nur einmal. Auf der Seite sehen Sie die Regeln für ein sicheres Passwort.'] };
    case 'registrierung_abgelehnt':
      return { betreff: 'Ihre Registrierung für die Raumbuchung', titel: 'Registrierung nicht angenommen',
        absaetze: [`Guten Tag ${n.registrierung.vorname} ${n.registrierung.nachname},`, 'leider können wir Ihre Registrierung für die Raumbuchung im Alten Amt Schuby nicht annehmen.'],
        kachel: { ueberschrift: 'Begründung', zeilen: [['', n.grund]] },
        nach: ['Bei Fragen wenden Sie sich bitte an die Gemeinde Schuby.'] };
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
    case 'termin_erinnerung': {
      const { t, g } = await terminDaten(env, n.termin);
      return { betreff: `Erinnerung: ${t.titel} am ${datumLang(t.datum)}`, titel: 'Erinnerung an Ihren Termin',
        absaetze: [`Guten Tag ${name(n.person)},`, 'wir erinnern Sie an Ihren Termin im Alten Amt.'],
        kachel: terminKachel(t, g), knopf: { text: 'Termin ansehen', url: `${basis(env)}/termin/${t.id}` },
        nach: ['Falls Sie den Raum nicht mehr brauchen, sagen Sie den Termin bitte unter „Meine Termine“ ab.'], ics: terminIcs(env, t, g) };
    }
    case 'catering_anfrage':
    case 'catering_kopie':
    case 'catering_absage': {
      const { t, g } = await terminDaten(env, n.termin);
      const k = n.kontakt;
      const kachel = terminKachel(t, g, { mitKontakt: true, mitOeffentlich: false });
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
          : 'für eine Veranstaltung im Alten Amt Schuby wird Catering angefragt. Bitte nehmen Sie direkt Kontakt mit der anfragenden Person auf, um Umfang und Preis abzusprechen.'],
        kachel, antwortAn: t.kontakt_email, nach: absage ? [] : ['Sie können direkt auf diese Mail antworten. Die Antwort geht an die anfragende Person.'],
        ics: terminIcs(env, t, g, absage) };
    }
    case 'erinnerung_offen':
      return { betreff: `${n.anfragen.length} offene ${n.anfragen.length === 1 ? 'Anfrage' : 'Anfragen'} warten auf Freigabe`, titel: 'Offene Anfragen',
        absaetze: [`Diese Anfragen sind seit mehr als ${n.tage} ${n.tage === 1 ? 'Tag' : 'Tagen'} offen:`],
        kachel: { ueberschrift: 'Offene Anfragen', zeilen: n.anfragen.map((t) => [datumLang(t.datum), `${t.beginn}–${t.ende} Uhr, ${t.titel} (${t.raum_name})`]) },
        knopf: { text: 'Zur Freigabeseite', url: `${basis(env)}/freigaben` } };
    case 'newsletter_bestaetigen':
      return { betreff: 'Bitte bestätigen Sie Ihre Anmeldung zum Newsletter', titel: 'Newsletter bestätigen',
        absaetze: ['Guten Tag,', 'Sie möchten über neue Veranstaltungen im Alten Amt Schuby informiert werden. Bitte bestätigen Sie Ihre Anmeldung.'],
        knopf: { text: 'Anmeldung bestätigen', url: n.link },
        nach: ['Der Link gilt 48 Stunden. Wenn Sie sich nicht angemeldet haben, ignorieren Sie diese Mail bitte. Ihre Adresse wird dann gelöscht.'] };
    case 'newsletter_neu':
      return { betreff: n.termine.length === 1 ? `Neu im Alten Amt: ${n.termine[0].titel}` : `${n.termine.length} neue Veranstaltungen im Alten Amt`,
        titel: 'Neue Veranstaltungen im Alten Amt',
        absaetze: ['Guten Tag,', 'diese Veranstaltungen sind neu im Kalender des Alten Amts:'],
        kachel: { ueberschrift: 'Neue Veranstaltungen', zeilen: n.termine.map((t) => [datumLang(t.datum), `${t.beginn} Uhr: ${t.titel}${t.verein_name ? ` (${t.verein_name})` : ''}, ${t.raum_name}`]) },
        knopf: { text: 'Alle Veranstaltungen ansehen', url: `${basis(env)}/?ansicht=liste` },
        nach: ['Sie bekommen diese Mail, weil Sie den Newsletter abonniert haben.'],
        abmeldeUrl: n.abmeldeUrl };
    default:
      throw new Error(`Unbekannte Mailvorlage: ${n.art}`);
  }
}

// ---------- Darstellung ----------

export async function darstellen(env, v) {
  const anbieter = await einstellung(env, 'impressum_anbieter', 'Gemeinde Schuby');
  const b = basis(env);
  const p = (s) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.5;color:#141414">${esc(s)}</p>`;
  const kachel = v.kachel ? `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px;background:#F6F7F2;border-radius:12px;border-left:5px solid #1238A8">
      <tr><td style="padding:16px 18px">
        <div style="font-family:'Fira Sans Condensed',Arial,sans-serif;font-weight:700;font-size:20px;color:#141414;margin-bottom:8px">${esc(v.kachel.ueberschrift)}</div>
        <table role="presentation" cellpadding="0" cellspacing="0" style="font-size:15px;line-height:1.5;color:#141414">
          ${v.kachel.zeilen.map(([k, w]) => `<tr>${k ? `<td style="padding:2px 16px 2px 0;color:#3F4A3F;font-weight:700;vertical-align:top;white-space:nowrap">${esc(k)}</td>` : ''}<td style="padding:2px 0;vertical-align:top" ${k ? '' : 'colspan="2"'}>${esc(w)}</td></tr>`).join('')}
        </table></td></tr></table>` : '';
  const knopf = v.knopf?.url ? `
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 20px"><tr><td style="background:#FFCC00;border-radius:24px">
      <a href="${esc(v.knopf.url)}" style="display:inline-block;padding:13px 26px;font-weight:700;font-size:16px;color:#141414;text-decoration:none">${esc(v.knopf.text)}</a>
    </td></tr></table>` : '';
  const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(v.betreff)}</title></head>
<body style="margin:0;padding:0;background:#F6F7F2;font-family:'Atkinson Hyperlegible',Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F7F2"><tr><td align="center" style="padding:24px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border-radius:14px;border-top:5px solid #FFCC00">
    <tr><td style="padding:22px 28px 8px">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        ${b ? `<td style="padding-right:12px"><img src="${esc(b)}/wappen.png" width="40" height="44" alt="Wappen der Gemeinde Schuby" style="display:block"></td>` : ''}
        <td><div style="font-family:'Fira Sans Condensed',Arial,sans-serif;font-weight:700;font-size:18px;letter-spacing:.02em;text-transform:uppercase;color:#141414">Altes Amt Schuby</div>
          <div style="font-size:13px;color:#3F4A3F">Raumverwaltung der Gemeinde Schuby</div></td></tr></table>
    </td></tr>
    <tr><td style="padding:12px 28px 8px">
      <h1 style="font-family:'Fira Sans Condensed',Arial,sans-serif;font-size:26px;line-height:1.2;margin:0 0 16px;color:#141414">${esc(v.titel)}</h1>
      ${(v.absaetze || []).map(p).join('')}${kachel}${knopf}${(v.nach || []).map(p).join('')}
    </td></tr>
    <tr><td style="padding:16px 28px 22px;border-top:1px solid #E3E6DF;font-size:13px;line-height:1.5;color:#3F4A3F">
      ${esc(anbieter)}${v.abmeldeUrl ? `<br><a href="${esc(v.abmeldeUrl)}" style="color:#1B5E26">Newsletter abbestellen</a>` : ''}
    </td></tr>
  </table></td></tr></table></body></html>`;

  const text = [
    'ALTES AMT SCHUBY – Raumverwaltung der Gemeinde Schuby', '', v.titel.toUpperCase(), '',
    ...(v.absaetze || []).flatMap((a) => [a, '']),
    ...(v.kachel ? [v.kachel.ueberschrift, ...v.kachel.zeilen.map(([k, w]) => (k ? `${k}: ${w}` : w)), ''] : []),
    ...(v.knopf?.url ? [`${v.knopf.text}: ${v.knopf.url}`, ''] : []),
    ...(v.nach || []).flatMap((a) => [a, '']),
    '--', anbieter, ...(v.abmeldeUrl ? [`Newsletter abbestellen: ${v.abmeldeUrl}`] : []),
  ].join('\n');
  return { html, text };
}
