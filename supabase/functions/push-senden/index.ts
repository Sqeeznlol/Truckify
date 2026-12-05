// Truckify, Phase 4: Push-Meldungen verschicken.
//
// Aufgerufen wird diese Funktion nur aus der Datenbank, vom Ausloeser auf
// orders. Der Aufruf traegt ein Geheimnis im Kopf, das im Vault steht.
// Ohne dieses Geheimnis antwortet die Funktion nicht.
//
// Einrichten: siehe supabase/LIESMICH.md.

import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

const GEHEIMNIS = Deno.env.get('PUSH_GEHEIMNIS') ?? '';
const VAPID_OEFFENTLICH = Deno.env.get('VAPID_OEFFENTLICH') ?? '';
const VAPID_GEHEIM = Deno.env.get('VAPID_GEHEIM') ?? '';
const VAPID_KONTAKT = Deno.env.get('VAPID_KONTAKT') ?? 'mailto:hallo@truckify.ch';

const db = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  // Der Dienstschluessel bleibt hier auf dem Server. Er kommt nie in den
  // Browser und nie ins Repo.
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
);

if (VAPID_OEFFENTLICH && VAPID_GEHEIM) {
  webpush.setVapidDetails(VAPID_KONTAKT, VAPID_OEFFENTLICH, VAPID_GEHEIM);
}

/** Kuerzt und entfernt Zeilenumbrueche, damit nichts Fremdes gross wird. */
function text(wert: unknown, laenge: number): string {
  return String(wert ?? '').replace(/\s+/g, ' ').trim().slice(0, laenge);
}

Deno.serve(async (anfrage) => {
  if (anfrage.method !== 'POST') {
    return new Response('nur POST', { status: 405 });
  }
  if (!GEHEIMNIS || anfrage.headers.get('x-truckify-geheimnis') !== GEHEIMNIS) {
    return new Response('nicht erlaubt', { status: 401 });
  }
  if (!VAPID_OEFFENTLICH || !VAPID_GEHEIM) {
    return new Response('keine Schluessel gesetzt', { status: 500 });
  }

  let auftrag: { nutzer?: string[]; titel?: string; text?: string; weg?: string };
  try {
    auftrag = await anfrage.json();
  } catch {
    return new Response('kein JSON', { status: 400 });
  }

  const nutzer = (auftrag.nutzer ?? []).filter((n) => typeof n === 'string').slice(0, 50);
  if (!nutzer.length) return Response.json({ gesendet: 0 });

  const { data: abos, error } = await db
    .from('push_abos')
    .select('id, endpunkt, p256dh, auth')
    .in('nutzer_id', nutzer)
    .limit(200);
  if (error) return new Response(error.message, { status: 500 });

  const inhalt = JSON.stringify({
    titel: text(auftrag.titel, 80) || 'Truckify',
    text: text(auftrag.text, 160),
    weg: text(auftrag.weg, 200) || '/'
  });

  let gesendet = 0;
  const weg: string[] = [];

  await Promise.all((abos ?? []).map(async (a) => {
    try {
      await webpush.sendNotification(
        { endpoint: a.endpunkt, keys: { p256dh: a.p256dh, auth: a.auth } },
        inhalt,
        { TTL: 1800, urgency: 'high' }
      );
      gesendet++;
    } catch (e) {
      // 404 und 410 heissen: dieses Geraet gibt es nicht mehr.
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) weg.push(a.id);
    }
  }));

  if (weg.length) await db.from('push_abos').delete().in('id', weg);

  return Response.json({ gesendet, entfernt: weg.length });
});
