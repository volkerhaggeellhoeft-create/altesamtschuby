// Mailversand. Der Versand über das Gmail-Konto des Alten Amts kommt in Schritt 3 Teil B.
// Bis dahin gibt die Funktion false zurück; die Seiten zeigen im Testsystem den Link stattdessen an.
// nachricht = { an, art, ...Daten für die Vorlage }
export async function mailSenden(env, nachricht) {
  return false;
}

// Schickt eine Nachricht an alle aktiven Personen mit einer der Rollen (z. B. Gebäudemanager und Bürgermeisterin).
export async function anRollen(env, rollen, nachricht) {
  const platz = rollen.map(() => '?').join(', ');
  const empfaenger = (await env.DB.prepare(
    `SELECT DISTINCT p.* FROM person p JOIN person_rolle pr ON pr.person_id = p.id JOIN rolle r ON r.id = pr.rolle_id
      WHERE p.status = 'aktiv' AND r.schluessel IN (${platz})`
  ).bind(...rollen).all()).results;
  let alle = true;
  for (const p of empfaenger) alle = (await mailSenden(env, { ...nachricht, an: p.email, person: p })) && alle;
  return alle && empfaenger.length > 0;
}
