/*
 * Raumverwaltung Altes Amt Schuby
 * Urheber: Volker Hagge Ellhöft, Schuby, volker.hagge-ellhoeft@t-online.de
 * Diese Software ist ein Geschenk an die Gemeinde Schuby zur Einweihung des Alten Amts am 20.03.2027.
 * Geschenkt wird das Recht, die Software für die Raumverwaltung der Gemeinde Schuby zu nutzen.
 * Das Urheberrecht und das geistige Eigentum bleiben bei Volker Hagge Ellhöft und sind nicht Teil
 * des Geschenks. Pflege und Weiterentwicklung erfolgen ausschließlich durch den Urheber.
 * Jede andere Nutzung, Weitergabe oder Nachnutzung ist nur mit seiner schriftlichen Zustimmung erlaubt.
 */
// Passwörter, Zufallswerte, Hashes und Cookies.
// Passwörter werden mit PBKDF2-SHA256 gehasht. Der gespeicherte Wert enthält Verfahren,
// Wiederholungen und Salz, damit die Stärke später erhöht werden kann.

const PBKDF2_WIEDERHOLUNGEN = 100000; // Höchstwert, den Cloudflare Workers für PBKDF2 zulässt
const enc = new TextEncoder();

const zuBase64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const ausBase64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const zuHex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

export function zufall(bytes = 32) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return zuBase64(a).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sha256Hex(text) {
  return zuHex(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}

async function pbkdf2(passwort, salz, wiederholungen) {
  const schluessel = await crypto.subtle.importKey('raw', enc.encode(passwort), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salz, iterations: wiederholungen }, schluessel, 256);
}

export async function passwortHashen(passwort) {
  const salz = new Uint8Array(16);
  crypto.getRandomValues(salz);
  const bits = await pbkdf2(passwort, salz, PBKDF2_WIEDERHOLUNGEN);
  return `pbkdf2-sha256$${PBKDF2_WIEDERHOLUNGEN}$${zuBase64(salz)}$${zuBase64(bits)}`;
}

export async function passwortPruefen(passwort, gespeichert) {
  if (!gespeichert) return false;
  const [verfahren, wdh, salz, soll] = gespeichert.split('$');
  if (verfahren !== 'pbkdf2-sha256') return false;
  const ist = new Uint8Array(await pbkdf2(passwort, ausBase64(salz), Number(wdh)));
  const sollBytes = ausBase64(soll);
  if (ist.length !== sollBytes.length) return false;
  let diff = 0;
  for (let i = 0; i < ist.length; i++) diff |= ist[i] ^ sollBytes[i]; // gleich lange Laufzeit
  return diff === 0;
}

// Passwortregeln (BSI-orientiert). Gibt die Liste der Regeln mit erfüllt ja/nein zurück.
export function passwortRegeln(passwort, wiederholung) {
  const p = passwort || '';
  return [
    { text: 'Mindestens 12 Zeichen', ok: p.length >= 12 },
    { text: 'Groß- und Kleinbuchstaben', ok: /[a-zäöüß]/.test(p) && /[A-ZÄÖÜ]/.test(p) },
    { text: 'Mindestens eine Ziffer', ok: /\d/.test(p) },
    { text: 'Mindestens ein Sonderzeichen', ok: /[^A-Za-zÄÖÜäöüß0-9]/.test(p) },
    { text: 'Beide Eingaben stimmen überein', ok: p.length > 0 && p === wiederholung },
  ];
}

// Prüft über den k-Anonymitäts-Dienst von "Have I Been Pwned", ob das Passwort in bekannten
// Datenlecks vorkommt. Übertragen werden nur die ersten 5 Zeichen des SHA-1-Hashes.
// Ist der Dienst nicht erreichbar, wird nicht blockiert.
export async function passwortGeleakt(passwort) {
  try {
    const hex = zuHex(await crypto.subtle.digest('SHA-1', enc.encode(passwort))).toUpperCase();
    const antwort = await fetch(`https://api.pwnedpasswords.com/range/${hex.slice(0, 5)}`, {
      headers: { 'Add-Padding': 'true', 'User-Agent': 'raumverwaltung' },
    });
    if (!antwort.ok) return false;
    const rest = hex.slice(5);
    return (await antwort.text()).split('\n').some((z) => {
      const [suffix, anzahl] = z.trim().split(':');
      return suffix === rest && Number(anzahl) > 0;
    });
  } catch {
    return false;
  }
}

export function cookieLesen(request, name) {
  const kopf = request.headers.get('Cookie') || '';
  for (const teil of kopf.split(';')) {
    const [k, ...v] = teil.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

export function cookieSetzen(name, wert, { maxAlter, sicher = true } = {}) {
  const teile = [`${name}=${encodeURIComponent(wert)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (sicher) teile.push('Secure');
  if (maxAlter !== undefined) teile.push(`Max-Age=${maxAlter}`);
  return teile.join('; ');
}
