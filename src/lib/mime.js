// Baut Mails im MIME-Format: Text- und HTML-Teil, optional Kalenderdatei als Anhang.
import { zufall } from './sicherheit.js';

const enc = new TextEncoder();

export function base64(text) {
  const bytes = enc.encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
const zeilen76 = (b64) => b64.replace(/.{1,76}/g, '$&\r\n');
// Kopfzeilen mit Umlauten als "encoded word" (RFC 2047)
const kopfText = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${base64(s)}?=`);
const ohneUmbruch = (s) => String(s || '').replace(/[\r\n]+/g, ' ').trim();

export function mailBauen({ vonName, vonAdresse, an, antwortAn, betreff, text, html, ics, icsName = 'termin.ics', icsMethode = 'PUBLISH', abmeldeUrl }) {
  const grenze1 = `misch-${zufall(12)}`;
  const grenze2 = `alt-${zufall(12)}`;
  const domain = vonAdresse.split('@')[1] || 'localhost';
  const kopf = [
    `From: ${kopfText(ohneUmbruch(vonName))} <${vonAdresse}>`,
    `To: <${ohneUmbruch(an)}>`,
    ...(antwortAn ? [`Reply-To: <${ohneUmbruch(antwortAn)}>`] : []),
    `Subject: ${kopfText(ohneUmbruch(betreff))}`,
    `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${zufall(16)}@${domain}>`,
    'MIME-Version: 1.0',
    ...(abmeldeUrl ? [`List-Unsubscribe: <${abmeldeUrl}>`, 'List-Unsubscribe-Post: List-Unsubscribe=One-Click'] : []),
  ];
  const alternativ = [
    `--${grenze2}`, 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', zeilen76(base64(text)),
    `--${grenze2}`, 'Content-Type: text/html; charset=utf-8', 'Content-Transfer-Encoding: base64', '', zeilen76(base64(html)),
    `--${grenze2}--`, '',
  ];
  if (!ics) {
    return [...kopf, `Content-Type: multipart/alternative; boundary="${grenze2}"`, '', ...alternativ].join('\r\n');
  }
  return [
    ...kopf, `Content-Type: multipart/mixed; boundary="${grenze1}"`, '',
    `--${grenze1}`, `Content-Type: multipart/alternative; boundary="${grenze2}"`, '', ...alternativ,
    `--${grenze1}`, `Content-Type: text/calendar; charset=utf-8; method=${icsMethode}; name="${icsName}"`,
    `Content-Disposition: attachment; filename="${icsName}"`, 'Content-Transfer-Encoding: base64', '', zeilen76(base64(ics)),
    `--${grenze1}--`, '',
  ].join('\r\n');
}
