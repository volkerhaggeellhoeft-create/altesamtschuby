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
import { html, seite } from '../lib/html.js';

export function appSeite(env, sitzung) {
  return seite({ titel: 'App fürs Handy', person: sitzung?.person, aktiv: 'app', umgebung: env.UMGEBUNG, inhalt: html`
    <div class="karte schmal-breit">
      <h1>App fürs Handy</h1>
      <p>Die Raumverwaltung lässt sich als App auf dem Handy installieren. Sie ist kostenlos und kann alles, was die Webseite kann. Termine sehen Sie ohne Anmeldung. Wer einen Zugang hat, meldet sich in der App mit derselben Kennung an.</p>
      <p class="nur-als-app hinweis ok">Sie benutzen die App bereits.</p>
      <button class="knopf haupt gross" type="button" data-installieren hidden>App jetzt installieren</button>
    </div>
    <div class="karte schmal-breit">
      <h2>Android</h2>
      <ol class="schritte">
        <li>Diese Seite in <strong>Chrome</strong> öffnen.</li>
        <li>Oben rechts auf das Menü mit den <strong>drei Punkten</strong> tippen.</li>
        <li><strong>Zum Startbildschirm hinzufügen</strong> oder <strong>App installieren</strong> wählen und bestätigen.</li>
      </ol>
    </div>
    <div class="karte schmal-breit">
      <h2>iPhone und iPad</h2>
      <ol class="schritte">
        <li>Diese Seite in <strong>Safari</strong> öffnen.</li>
        <li>Auf <strong>Teilen</strong> tippen (Quadrat mit Pfeil nach oben). Je nach Version steckt es hinter den <strong>drei Punkten</strong>.</li>
        <li>Nach unten blättern, <strong>Zum Home-Bildschirm</strong> wählen und mit <strong>Hinzufügen</strong> bestätigen.</li>
      </ol>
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
