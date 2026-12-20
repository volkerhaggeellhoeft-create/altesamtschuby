/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Schlanker SMTP-Client für Cloudflare Workers (TCP-Socket mit TLS), z. B. Gmail mit App-Passwort.
// Eine Verbindung kann mehrere Mails nacheinander verschicken.
import { connect } from 'cloudflare:sockets';

const enc = new TextEncoder();
const dec = new TextDecoder();
const ZEITLIMIT_MS = 15000;

function mitZeitlimit(versprechen, text) {
  let timer;
  return Promise.race([
    versprechen,
    new Promise((_, nein) => { timer = setTimeout(() => nein(new Error(`Zeitüberschreitung: ${text}`)), ZEITLIMIT_MS); }),
  ]).finally(() => clearTimeout(timer));
}

export class SmtpVerbindung {
  constructor({ host, port, tls = true, benutzer, passwort }) {
    Object.assign(this, { host, port: Number(port), tls, benutzer, passwort });
    this.puffer = '';
  }

  async oeffnen() {
    this.socket = connect({ hostname: this.host, port: this.port }, { secureTransport: this.tls ? 'on' : 'off', allowHalfOpen: false });
    this.schreiber = this.socket.writable.getWriter();
    this.leser = this.socket.readable.getReader();
    await this.antwort([220], 'Begrüßung');
    await this.befehl(`EHLO ${this.host === 'localhost' ? 'localhost' : 'raumverwaltung.altes-amt'}`, [250]);
    if (this.benutzer) {
      const plain = btoa(String.fromCharCode(...enc.encode(`\0${this.benutzer}\0${this.passwort}`)));
      await this.befehl(`AUTH PLAIN ${plain}`, [235], 'AUTH PLAIN ***');
    }
  }

  async zeileLesen() {
    while (!this.puffer.includes('\r\n')) {
      const { value, done } = await mitZeitlimit(this.leser.read(), 'Antwort des Mailservers');
      if (done) throw new Error('Mailserver hat die Verbindung beendet');
      this.puffer += dec.decode(value, { stream: true });
    }
    const i = this.puffer.indexOf('\r\n');
    const zeile = this.puffer.slice(0, i);
    this.puffer = this.puffer.slice(i + 2);
    return zeile;
  }

  // Liest eine (ggf. mehrzeilige) Antwort und prüft den Statuscode
  async antwort(erwartet, wofuer) {
    let zeile;
    do { zeile = await this.zeileLesen(); } while (zeile[3] === '-');
    const code = Number(zeile.slice(0, 3));
    if (!erwartet.includes(code)) throw new Error(`SMTP ${wofuer}: ${zeile.slice(0, 200)}`);
    return zeile;
  }

  async befehl(text, erwartet, protokollText = text) {
    await this.schreiber.write(enc.encode(`${text}\r\n`));
    return this.antwort(erwartet, protokollText.split(' ')[0]);
  }

  async senden(von, an, roh) {
    await this.befehl(`MAIL FROM:<${von}>`, [250]);
    await this.befehl(`RCPT TO:<${an}>`, [250, 251]);
    await this.befehl('DATA', [354]);
    // Punkte am Zeilenanfang verdoppeln (RFC 5321), Ende mit "."
    const daten = roh.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..');
    await this.schreiber.write(enc.encode(`${daten}\r\n.\r\n`));
    await this.antwort([250], 'Mailinhalt');
  }

  async schliessen() {
    try { await this.befehl('QUIT', [221]); } catch { /* egal */ }
    try { await this.socket.close(); } catch { /* egal */ }
  }
}
