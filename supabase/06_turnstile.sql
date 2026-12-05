-- Truckify, Phase 4: Schutz vor Missbrauch mit Cloudflare Turnstile.
--
-- Zweck: Niemand soll mit einem Skript hunderte Bestellungen oder
-- hunderte Trucks anlegen. Die drei offenen Bestellungen pro Person
-- bremsen nur, solange jemand nicht laufend neue anonyme Zugaenge macht.
--
-- Weg: Der Browser loest ein Raetsel bei Cloudflare und schickt den
-- Nachweis an die Edge-Funktion turnstile-pruefen. Nur diese Funktion
-- traegt hier eine Freigabe ein, mit dem Dienstschluessel. Der Browser
-- kann das nicht.
--
-- Eingeschaltet ist der Schutz erst, wenn im Vault 'turnstile_an' auf
-- 'ja' steht. Ohne das laeuft alles wie vorher. So kann die App nie
-- daran ersticken, dass der Schluessel fehlt.
--
-- Reihenfolge: nach 03_funktionen.sql einspielen.

create table if not exists public.turnstile_frei (
  nutzer_id uuid primary key references auth.users(id) on delete cascade,
  bis       timestamptz not null,
  zeit      timestamptz not null default now()
);

alter table public.turnstile_frei enable row level security;
revoke all on public.turnstile_frei from anon, authenticated;

-- Jeder sieht nur, ob er selbst frei ist. Geschrieben wird nur mit dem
-- Dienstschluessel, also allein von der Edge-Funktion.
drop policy if exists turnstile_frei_lesen on public.turnstile_frei;
create policy turnstile_frei_lesen on public.turnstile_frei
  for select to authenticated
  using (nutzer_id = auth.uid());
grant select on public.turnstile_frei to authenticated;

/* ---------- Ist der Schutz an? ---------- */

create or replace function public.turnstile_an()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_wert text;
begin
  if to_regclass('vault.decrypted_secrets') is null then return false; end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1'
    into v_wert using 'turnstile_an';
  return lower(coalesce(v_wert, '')) = 'ja';
exception when others then
  return false;
end;
$$;

/* ---------- Pruefung ---------- */

-- Gilt fuer Bestellungen und fuer neue Trucks. Beides sind Dinge, die
-- ein Skript in Mengen anlegen koennte.
create or replace function public.turnstile_wache()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nutzer uuid := auth.uid();
begin
  if not public.turnstile_an() then return new; end if;
  if v_nutzer is null then
    raise exception 'nicht-erlaubt: Nicht angemeldet';
  end if;

  if not exists (
    select 1 from public.turnstile_frei f
    where f.nutzer_id = v_nutzer and f.bis > now()
  ) then
    raise exception 'ungueltig: Die Pruefung fehlt oder ist abgelaufen';
  end if;

  return new;
end;
$$;

drop trigger if exists orders_turnstile_trigger on public.orders;
create trigger orders_turnstile_trigger
  before insert on public.orders
  for each row execute function public.turnstile_wache();

drop trigger if exists trucks_turnstile_trigger on public.trucks;
create trigger trucks_turnstile_trigger
  before insert on public.trucks
  for each row execute function public.turnstile_wache();

/* ---------- Aufraeumen ---------- */

-- Alte Freigaben sind wertlos. Wer mag, laesst das taeglich laufen.
create or replace function public.turnstile_aufraeumen()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.turnstile_frei where bis < now() - interval '1 day';
$$;

revoke all on function public.turnstile_an() from public, anon;
revoke all on function public.turnstile_aufraeumen() from public, anon, authenticated;
grant execute on function public.turnstile_an() to authenticated;
