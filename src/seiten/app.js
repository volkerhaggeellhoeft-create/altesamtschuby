/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Anleitung: Raumverwaltung als App auf dem Handy installieren.
import { G } from '../lib/gemeinde.js';
import { html, roh, seite } from '../lib/html.js';

// Kleine Bilder der Knöpfe, wie sie auf dem iPhone aussehen (eigene Zeichnungen)
const BILDER = {
  teilen: '<path d="M8 10H6.5v10h11V10H16M12 14.5V3.5M8.5 7L12 3.5 15.5 7"/>',
  striche: '<path d="M5 8h14M5 12h14M5 16h9"/>',
  punkte: '<path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="3"/>',
  plus: '<rect x="4.5" y="4.5" width="15" height="15" rx="3.5"/><path d="M12 8.5v7M8.5 12h7"/>',
};
const bild = (name) => roh(`<span class="knopfbild" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${BILDER[name]}</svg></span>`);

const abschluss = html`
        <li>Nach unten blättern und ${bild('plus')} <strong>Zum Home-Bildschirm</strong> antippen. Nicht zu sehen? Dann zuerst <strong>Mehr anzeigen</strong> antippen.</li>
        <li>Den Schalter <strong>Als Web-App öffnen</strong> eingeschaltet lassen, falls er erscheint. Dann oben rechts <strong>Hinzufügen</strong> antippen.</li>`;

export function appSeite(env, sitzung) {
  return seite({ titel: 'App fürs Handy', person: sitzung?.person, aktiv: 'app', umgebung: env.UMGEBUNG, inhalt: html`
    <div class="karte schmal-breit">
      <h1>App fürs Handy</h1>
      <p>Die Raumverwaltung lässt sich als App auf dem Handy installieren. Sie ist kostenlos und kann alles, was die Webseite kann. Termine sehen Sie ohne Anmeldung. Wer einen Zugang hat, meldet sich in der App mit derselben Kennung an.</p>
      <p class="nur-als-app hinweis ok">Sie benutzen die App bereits.</p>
      <button class="knopf haupt gross" type="button" data-installieren hidden>App jetzt installieren</button>
    </div>
    <div class="karte schmal-breit" id="anleitung-android">
      <h2>Android</h2>
      <ol class="schritte">
        <li>Diese Seite in <strong>Chrome</strong> öffnen.</li>
        <li>Oben rechts auf das Menü mit den <strong>drei Punkten</strong> tippen.</li>
        <li><strong>Zum Startbildschirm hinzufügen</strong> oder <strong>App installieren</strong> wählen und bestätigen.</li>
      </ol>
    </div>
    <div class="karte schmal-breit" id="anleitung-iphone">
      <h2>iPhone und iPad</h2>
      <p>Bitte in <strong>Safari</strong> öffnen (Symbol mit dem blauen Kompass). Der Weg hängt von der iOS-Version ab. Sie steht unter <strong>Einstellungen</strong>, <strong>Allgemein</strong>, <strong>Info</strong>.</p>
      <details class="version" data-ios="27" open><summary>iOS 27</summary><ol class="schritte">
        <li>Unten <strong>links</strong> neben der Internetadresse auf die Striche ${bild('striche')} tippen. Sind sie nicht zu sehen, zuerst die Adresse unten antippen.</li>
        <li>${bild('teilen')} <strong>Teilen</strong> antippen.</li>${abschluss}
      </ol></details>
      <details class="version" data-ios="26" open><summary>iOS 26</summary><ol class="schritte">
        <li>Unten <strong>rechts</strong> neben der Internetadresse auf die drei Punkte ${bild('punkte')} tippen.</li>
        <li>${bild('teilen')} <strong>Teilen</strong> antippen. Ist dieses Symbol schon ohne die drei Punkte zu sehen, tippen Sie es direkt an.</li>${abschluss}
      </ol></details>
      <details class="version" data-ios="18" open><summary>iOS 18 und älter</summary><ol class="schritte">
        <li>In der Mitte der unteren Leiste auf ${bild('teilen')} <strong>Teilen</strong> tippen. Auf dem iPad steht das Symbol oben rechts.</li>${abschluss}
      </ol></details>
      <p>Danach liegt das Wappen mit dem Namen <strong>${G.kurzname}</strong> auf dem Home-Bildschirm. Öffnen Sie die App ab jetzt immer darüber.</p>
    </div>
    <div class="karte schmal-breit">
      <h2>Sicherheit</h2>
      <p>Empfohlen ist ein Handy, das noch Sicherheitsupdates bekommt. Ältere Geräte werden nicht ausgesperrt. Die App speichert keine Termine und keine persönlichen Daten auf dem Handy, sondern nur Gestaltung, Schriften und Wappen. Auf dem Handy bleibt außerdem das technisch nötige Anmelde-Cookie, bis Sie sich abmelden oder die Anmeldung abläuft.</p>
    </div>` });
}

export const appKasten = () => html`
  <section class="karte newsletter-kasten app-kasten" aria-labelledby="h-app">
    <div><h2 id="h-app">Als App aufs Handy</h2>
      <p>Kostenlos für Android und iPhone, mit allen Funktionen dieser Seite.</p></div>
    <a class="knopf" href="/app">So geht es</a>
  </section>`;
