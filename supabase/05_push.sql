-- Truckify, Phase 4: Push-Meldungen.
--
-- Zweck: Der Truck merkt, dass eine Bestellung da ist, auch wenn die App
-- zu ist. Der Kunde merkt, dass sein Essen bereit ist.
--
-- Weg: Der Browser meldet sich beim Push-Dienst seines Herstellers an und
-- legt die Adresse hier ab. Ein Ausloeser auf orders ruft die Funktion
-- push-senden auf, die die Meldung an diese Adressen schickt.
--
-- Reihenfolge: nach 03_funktionen.sql einspielen.

/* ---------- Tabelle ---------- */

create table if not exists public.push_abos (
  id        uuid primary key default gen_random_uuid(),
  nutzer_id uuid not null references auth.users(id) on delete cascade,
  endpunkt  text not null unique check (length(endpunkt) between 20 and 1000),
  p256dh    text not null check (length(p256dh) between 10 and 300),
  auth      text not null check (length(auth) between 4 and 200),
  geraet    text not null default '' check (length(geraet) <= 120),
  zeit      timestamptz not null default now()
);

create index if not exists push_abos_nutzer_idx on public.push_abos (nutzer_id);

alter table public.push_abos enable row level security;
revoke all on public.push_abos from anon, authenticated;
grant select, delete on public.push_abos to authenticated;

-- Jeder sieht und loescht nur seine eigenen Anmeldungen. Angelegt wird
-- ausschliesslich ueber die Funktion unten.
drop policy if exists push_abos_lesen on public.push_abos;
create policy push_abos_lesen on public.push_abos
  for select to authenticated
  using (nutzer_id = auth.uid());

drop policy if exists push_abos_loeschen on public.push_abos;
create policy push_abos_loeschen on public.push_abos
  for delete to authenticated
  using (nutzer_id = auth.uid());

/* ---------- Anmelden ---------- */

-- Dieselbe Adresse kann einem anderen Zugang gehoert haben, etwa wenn
-- sich auf einem Geraet jemand anderes anmeldet. Darum uebernimmt der
-- neue Zugang die Zeile.
create or replace function public.push_anmelden(
  p_endpunkt text,
  p_p256dh   text,
  p_auth     text,
  p_geraet   text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'nicht-erlaubt: Nicht angemeldet';
  end if;
  if coalesce(btrim(p_endpunkt), '') = '' then
    raise exception 'ungueltig: Keine Adresse';
  end if;

  insert into public.push_abos (nutzer_id, endpunkt, p256dh, auth, geraet)
  values (auth.uid(), btrim(p_endpunkt), p_p256dh, p_auth, left(coalesce(p_geraet, ''), 120))
  on conflict (endpunkt) do update
    set nutzer_id = auth.uid(),
        p256dh    = excluded.p256dh,
        auth      = excluded.auth,
        geraet    = excluded.geraet,
        zeit      = now()
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.push_abmelden(p_endpunkt text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_abos
  where endpunkt = btrim(p_endpunkt) and nutzer_id = auth.uid();
$$;

revoke all on function public.push_anmelden(text, text, text, text) from public, anon;
revoke all on function public.push_abmelden(text) from public, anon;
grant execute on function public.push_anmelden(text, text, text, text) to authenticated;
grant execute on function public.push_abmelden(text) to authenticated;

/* ---------- Senden ---------- */

-- Ruft die Edge-Funktion push-senden auf. Adresse und Geheimnis stehen
-- im Vault, nicht im Code. Fehlt eines davon, passiert nichts: die
-- Bestellung geht trotzdem durch. Eine Meldung ist nie wichtiger als
-- die Bestellung selbst.
create or replace function public.push_senden(
  p_nutzer uuid[],
  p_titel  text,
  p_text   text,
  p_weg    text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url       text;
  v_geheimnis text;
begin
  if p_nutzer is null or array_length(p_nutzer, 1) is null then return; end if;
  if to_regclass('vault.decrypted_secrets') is null then return; end if;
  if to_regproc('net.http_post') is null then return; end if;

  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1'
    into v_url using 'push_funktion_url';
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1'
    into v_geheimnis using 'push_geheimnis';
  if coalesce(v_url, '') = '' or coalesce(v_geheimnis, '') = '' then return; end if;

  execute 'select net.http_post(url := $1, headers := $2, body := $3)'
    using
      v_url,
      jsonb_build_object(
        'Content-Type', 'application/json',
        'x-truckify-geheimnis', v_geheimnis
      ),
      jsonb_build_object(
        'nutzer', to_jsonb(p_nutzer),
        'titel',  left(coalesce(p_titel, ''), 80),
        'text',   left(coalesce(p_text, ''), 160),
        'weg',    left(coalesce(p_weg, '/'), 200)
      );
exception when others then
  -- Eine fehlgeschlagene Meldung darf nie eine Bestellung verhindern.
  return;
end;
$$;

revoke all on function public.push_senden(uuid[], text, text, text) from public, anon, authenticated;

/* ---------- Ausloeser ---------- */

-- Neue Bestellung: Meldung an den Inhaber des Trucks.
create or replace function public.orders_push_neu()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inhaber uuid;
  v_name    text;
begin
  select t.inhaber, t.name into v_inhaber, v_name
  from public.trucks t where t.id = new.truck_id;
  if v_inhaber is null then return new; end if;

  perform public.push_senden(
    array[v_inhaber],
    'Neue Bestellung',
    'Nummer ' || new.nummer || ', Abholung ' || to_char(new.abholzeit, 'HH24:MI'),
    '/portal/bestellungen'
  );
  return new;
end;
$$;

-- Bestellung bereit: Meldung an den Kunden.
create or replace function public.orders_push_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if new.status is not distinct from old.status then return new; end if;
  if new.status <> 'bereit' then return new; end if;

  select t.name into v_name from public.trucks t where t.id = new.truck_id;

  perform public.push_senden(
    array[new.kunde_id],
    'Bestellung bereit',
    coalesce(v_name, 'Der Truck') || ' wartet. Nummer ' || new.nummer || '.',
    '/verfolgen/' || new.id
  );
  return new;
end;
$$;

drop trigger if exists orders_push_neu_trigger on public.orders;
create trigger orders_push_neu_trigger
  after insert on public.orders
  for each row execute function public.orders_push_neu();

drop trigger if exists orders_push_status_trigger on public.orders;
create trigger orders_push_status_trigger
  after update of status on public.orders
  for each row execute function public.orders_push_status();
