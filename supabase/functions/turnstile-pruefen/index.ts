// Truckify, Phase 4: Turnstile-Nachweis pruefen.
//
// Der Browser loest bei Cloudflare ein Raetsel und schickt den Nachweis
// hierher. Diese Funktion prueft ihn bei Cloudflare nach und traegt fuer
// den angemeldeten Zugang eine Freigabe ein. Nur sie darf das: in der
// Tabelle turnstile_frei hat der Browser kein insert.
//
// Einrichten: siehe supabase/LIESMICH.md.

import { createClient } from 'npm:@supabase/supabase-js@2';

const GEHEIM = Deno.env.get('TURNSTILE_GEHEIM') ?? '';
const URL_SUPABASE = Deno.env.get('SUPABASE_URL') ?? '';
const ANON = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const DIENST = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

/** So lange gilt eine Freigabe. Danach wird neu geprueft. */
const MINUTEN = 30;

const kopf = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info'
};

Deno.serve(async (anfrage) => {
  if (anfrage.method === 'OPTIONS') return new Response('ok', { headers: kopf });
  if (anfrage.method !== 'POST') {
    return new Response('nur POST', { status: 405, headers: kopf });
  }
  if (!GEHEIM) {
    return new Response('kein Schluessel gesetzt', { status: 500, headers: kopf });
  }

  const jwt = anfrage.headers.get('Authorization') ?? '';
  if (!jwt) return new Response('nicht angemeldet', { status: 401, headers: kopf });

  let token = '';
  try {
    token = String((await anfrage.json()).token ?? '');
  } catch {
    return new Response('kein JSON', { status: 400, headers: kopf });
  }
  if (!token || token.length > 2048) {
    return new Response('kein Nachweis', { status: 400, headers: kopf });
  }

  // Wer fragt? Der Zugang kommt aus dem Token des Browsers, nie aus dem
  // Rumpf der Anfrage.
  const alsNutzer = createClient(URL_SUPABASE, ANON, {
    global: { headers: { Authorization: jwt } }
  });
  const { data: wer, error: werFehler } = await alsNutzer.auth.getUser();
  if (werFehler || !wer?.user) {
    return new Response('nicht angemeldet', { status: 401, headers: kopf });
  }

  const form = new FormData();
  form.append('secret', GEHEIM);
  form.append('response', token);
  const ip = anfrage.headers.get('CF-Connecting-IP');
  if (ip) form.append('remoteip', ip);

  const antwort = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST', body: form
  });
  const ergebnis = await antwort.json();
  if (!ergebnis.success) {
    return Response.json({ frei: false }, { status: 403, headers: kopf });
  }

  const bis = new Date(Date.now() + MINUTEN * 60 * 1000).toISOString();
  const dienst = createClient(URL_SUPABASE, DIENST);
  const { error } = await dienst.from('turnstile_frei')
    .upsert({ nutzer_id: wer.user.id, bis }, { onConflict: 'nutzer_id' });
  if (error) return new Response(error.message, { status: 500, headers: kopf });

  return Response.json({ frei: true, bis }, { headers: kopf });
});
