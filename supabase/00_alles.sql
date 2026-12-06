-- Truckify: alle SQL-Dateien in einer, zum einmaligen Einfuegen in den
-- SQL Editor von Supabase.
--
-- Diese Datei wird erzeugt, nicht von Hand gepflegt. Geaendert wird
-- immer die einzelne Datei. Danach neu erzeugen:
--
--   bash supabase/erzeugen.sh
--
-- Ein Test prueft, dass diese Datei zu den einzelnen passt.
--
-- === ab hier erzeugt ===
-- Truckify, Phase 2: Tabellen, Typen und Grenzen.
-- Reihenfolge: 01_schema, 02_rls, 03_funktionen, 04_storage.
--
-- Grundsatz: Dem Browser wird nie getraut. Alles, was gerechnet oder
-- geprueft werden muss, steht in 03_funktionen.sql. Die Tabellen hier
-- halten nur die Grenzen, die immer gelten.

-- Alles in der Zeitzone Zuerich rechnen. Ein "Tag" ist der Schweizer Tag.
create or replace function public.heute()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'Europe/Zurich')::date $$;

/* ---------- Typen ---------- */

do $$ begin
  create type public.bestellstatus as enum
    ('neu', 'angenommen', 'bereit', 'abgeholt', 'abgelehnt', 'storniert');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.spot_art as enum
    ('baustelle', 'zwischennutzung', 'event', 'gewerbe');
exception when duplicate_object then null; end $$;

/* ---------- Betreiber ---------- */

-- Wer hier steht, darf die Verwaltung sehen. Eintraege macht nur, wer
-- schon drin steht, oder Julian von Hand im Supabase-Dashboard.
create table if not exists public.admins (
  email      text primary key check (position('@' in email) > 1 and length(email) <= 160),
  angelegt   timestamptz not null default now()
);

/* ---------- Trucks ---------- */

create table if not exists public.trucks (
  id             uuid primary key default gen_random_uuid(),
  inhaber        uuid not null references auth.users(id) on delete cascade,
  name           text not null check (length(btrim(name)) between 2 and 60),
  kueche         text not null default '' check (length(kueche) <= 40),
  beschreibung   text not null default '' check (length(beschreibung) <= 500),
  telefon        text not null default '' check (length(telefon) <= 30),
  foto           text check (length(foto) <= 400),
  zahlung        text[] not null default '{bar}'
                 check (zahlung <@ array['bar','twint','karte']::text[]),
  vorbestellung  boolean not null default true,
  geprueft       boolean not null default false,
  ausgeblendet   boolean not null default false,
  erstellt       timestamptz not null default now()
);

-- Eine Person fuehrt einen Truck. Mehr braucht es jetzt nicht und es
-- macht die Zugriffsregeln einfach.
create unique index if not exists trucks_inhaber_idx on public.trucks (inhaber);
create index if not exists trucks_sichtbar_idx on public.trucks (geprueft, ausgeblendet);

/* ---------- Kontakt des Inhabers ---------- */

-- Name und E-Mail des Inhabers sind nicht oeffentlich. Darum stehen sie
-- nicht in trucks (das jeder lesen darf), sondern hier. Lesen duerfen nur
-- der Inhaber selbst und der Betreiber. Geschrieben wird beim Eintragen
-- ueber truck_anlegen.
create table if not exists public.truck_kontakt (
  truck_id      uuid primary key references public.trucks(id) on delete cascade,
  inhaber_name  text not null check (length(btrim(inhaber_name)) between 2 and 80),
  email         text not null check (length(email) between 5 and 160 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  erstellt      timestamptz not null default now()
);

/* ---------- Gerichte und Tagesmenue ---------- */

create table if not exists public.menu_items (
  id           uuid primary key default gen_random_uuid(),
  truck_id     uuid not null references public.trucks(id) on delete cascade,
  name         text not null check (length(btrim(name)) between 2 and 80),
  beschreibung text not null default '' check (length(beschreibung) <= 200),
  preis        numeric(7,2) not null check (preis >= 0.50 and preis <= 200.00),
  verfuegbar   boolean not null default true,
  sortierung   integer not null default 0,
  foto         text check (length(foto) <= 400),
  erstellt     timestamptz not null default now()
);

-- Spalte nachgetragen (V-Fotos pro Gericht), falls die Tabelle schon besteht.
alter table public.menu_items add column if not exists foto text;
do $$ begin
  alter table public.menu_items add constraint menu_items_foto_check check (length(foto) <= 400);
exception when duplicate_object then null; end $$;

create index if not exists menu_items_truck_idx on public.menu_items (truck_id);

-- Eine Zeile je Gericht und Tag. Fremdschluessel halten das Menue sauber.
create table if not exists public.daily_menu (
  truck_id     uuid not null references public.trucks(id) on delete cascade,
  tag          date not null,
  menu_item_id uuid not null references public.menu_items(id) on delete cascade,
  primary key (truck_id, tag, menu_item_id)
);

create index if not exists daily_menu_tag_idx on public.daily_menu (tag, truck_id);

/* ---------- Plaetze des Betreibers ---------- */

create table if not exists public.spots (
  id        uuid primary key default gen_random_uuid(),
  adresse   text not null check (length(btrim(adresse)) between 4 and 160),
  art       public.spot_art not null,
  personen  integer not null default 0 check (personen between 0 and 100000),
  strom     boolean not null default false,
  lat       double precision not null check (lat between 45.6 and 47.9),
  lon       double precision not null check (lon between 5.8 and 10.6),
  erstellt  timestamptz not null default now()
);

/* ---------- Standort eines Trucks pro Tag ---------- */

create table if not exists public.plan (
  id           uuid primary key default gen_random_uuid(),
  truck_id     uuid not null references public.trucks(id) on delete cascade,
  tag          date not null,
  spot_id      uuid references public.spots(id) on delete set null,
  adresse      text not null check (length(btrim(adresse)) between 4 and 160),
  lat          double precision not null check (lat between 45.6 and 47.9),
  lon          double precision not null check (lon between 5.8 and 10.6),
  von          time not null,
  bis          time not null,
  ausverkauft  boolean not null default false,
  erstellt     timestamptz not null default now(),
  check (bis > von)
);

-- Ein Truck steht an einem Tag an einem Ort.
create unique index if not exists plan_truck_tag_idx on public.plan (truck_id, tag);
-- Pro Platz und Tag hoechstens ein Truck. Das erzwingt die Datenbank,
-- nicht der Browser.
create unique index if not exists plan_spot_tag_idx
  on public.plan (spot_id, tag) where spot_id is not null;
create index if not exists plan_tag_idx on public.plan (tag);

/* ---------- Bestellungen ---------- */

-- posten und total schreibt ausschliesslich public.bestellen(). Der
-- Client hat auf dieser Tabelle kein insert und kein update.
create table if not exists public.orders (
  id         uuid primary key default gen_random_uuid(),
  kunde_id   uuid not null references auth.users(id) on delete cascade,
  truck_id   uuid not null references public.trucks(id) on delete cascade,
  truck_name text not null,
  tag        date not null,
  posten     jsonb not null check (jsonb_array_length(posten) between 1 and 20),
  total      numeric(8,2) not null check (total > 0 and total <= 5000),
  abholzeit  timestamptz not null,
  vorname    text not null check (length(btrim(vorname)) between 2 and 40),
  anmerkung  text not null default '' check (length(anmerkung) <= 200),
  nummer     integer not null check (nummer between 100 and 9999),
  status     public.bestellstatus not null default 'neu',
  verlauf    jsonb not null default '[]'::jsonb,
  erstellt   timestamptz not null default now()
);

-- Die Abholnummer ist je Truck und Tag eindeutig.
create unique index if not exists orders_nummer_idx on public.orders (truck_id, tag, nummer);
create index if not exists orders_kunde_idx on public.orders (kunde_id, erstellt desc);
create index if not exists orders_truck_idx on public.orders (truck_id, tag, abholzeit);
-- Fuer die Grenze von drei offenen Bestellungen je Person.
create index if not exists orders_offen_idx on public.orders (kunde_id)
  where status in ('neu', 'angenommen', 'bereit');

/* ---------- Bewertungen ---------- */

create table if not exists public.reviews (
  id        uuid primary key default gen_random_uuid(),
  truck_id  uuid not null references public.trucks(id) on delete cascade,
  kunde_id  uuid not null references auth.users(id) on delete cascade,
  sterne    smallint not null check (sterne between 1 and 5),
  text      text not null default '' check (length(text) <= 400),
  zeit      timestamptz not null default now(),
  unique (truck_id, kunde_id)
);

create index if not exists reviews_truck_idx on public.reviews (truck_id);

/* ---------- Meldungen von Kunden ---------- */

-- Eine Meldung ist ein Beleg fuer den Betreiber. Sie haengt bewusst an
-- keinem Fremdschluessel: sie soll den gemeldeten Truck und den
-- meldenden Zugang ueberleben. Deshalb steht der Truck-Name als Kopie
-- daneben. Geschrieben wird nur ueber public.melden().
create table if not exists public.reports (
  id         uuid primary key default gen_random_uuid(),
  truck_id   uuid,
  truck_name text not null default '',
  kunde_id   uuid,
  grund      text not null check (length(btrim(grund)) between 2 and 60),
  text       text not null default '' check (length(text) <= 400),
  erledigt   boolean not null default false,
  zeit       timestamptz not null default now()
);

create index if not exists reports_offen_idx on public.reports (erledigt, zeit desc);

/* ---------- Live-Updates ---------- */

-- Der Client hoert auf Aenderungen. Welche Zeilen er sieht, entscheidet
-- weiterhin RLS.
do $$ begin
  alter publication supabase_realtime add table public.orders;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.plan;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.trucks;
exception when duplicate_object then null; end $$;
-- Truckify, Phase 2: Zugriffsregeln.
--
-- Auf jeder Tabelle ist RLS an. Ohne Regel ist alles gesperrt.
-- Grundsatz: Lesen ist offen, wo es offen sein muss. Schreiben geht
-- fast nur ueber die Funktionen in 03_funktionen.sql.

/* ---------- Hilfen ---------- */

-- Ist der angemeldete Mensch Betreiber der Plattform?
create or replace function public.ist_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admins a
    where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  )
$$;

-- Gehoert dieser Truck dem angemeldeten Menschen?
create or replace function public.ist_mein_truck(p_truck_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.trucks t
    where t.id = p_truck_id and t.inhaber = auth.uid()
  )
$$;

-- Beide Hilfen werden aus Regeln aufgerufen, die auch fuer Gaeste
-- gelten. Ohne das Recht fuer anon koennte ein Gast keinen Truck lesen.
revoke all on function public.ist_admin() from public;
revoke all on function public.ist_mein_truck(uuid) from public;
grant execute on function public.ist_admin() to anon, authenticated;
grant execute on function public.ist_mein_truck(uuid) to anon, authenticated;

/* ---------- RLS einschalten ---------- */

alter table public.admins     enable row level security;
alter table public.trucks     enable row level security;
alter table public.menu_items enable row level security;
alter table public.daily_menu enable row level security;
alter table public.spots      enable row level security;
alter table public.plan       enable row level security;
alter table public.orders     enable row level security;
alter table public.reviews    enable row level security;
alter table public.reports    enable row level security;

-- Niemand darf an den Tabellen vorbei. Auch anon und authenticated
-- bekommen nur, was die Regeln unten erlauben.
revoke all on all tables in schema public from anon, authenticated;

grant select on public.trucks, public.menu_items, public.daily_menu,
                public.spots,  public.plan,       public.reviews
  to anon, authenticated;
grant select on public.orders, public.reports, public.admins to authenticated;
grant insert, update, delete on public.trucks, public.menu_items, public.daily_menu to authenticated;
grant delete on public.plan to authenticated;

/* ---------- admins ---------- */

-- Nur Betreiber sehen die Liste. Geaendert wird sie im Dashboard.
drop policy if exists admins_lesen on public.admins;
create policy admins_lesen on public.admins
  for select to authenticated
  using (public.ist_admin());

/* ---------- trucks ---------- */

-- Jeder sieht geprüfte, nicht ausgeblendete Trucks. Der Inhaber sieht
-- seinen eigenen immer, auch solange er noch nicht geprueft ist.
drop policy if exists trucks_lesen on public.trucks;
create policy trucks_lesen on public.trucks
  for select to anon, authenticated
  using (
    (geprueft and not ausgeblendet)
    or inhaber = auth.uid()
    or public.ist_admin()
  );

-- Ein Truck traegt sich selbst ein, aber nur fuer sich selbst und nie
-- gleich als geprueft.
drop policy if exists trucks_anlegen on public.trucks;
create policy trucks_anlegen on public.trucks
  for insert to authenticated
  with check (inhaber = auth.uid() and geprueft = false and ausgeblendet = false);

-- Der Inhaber aendert nur seinen eigenen Truck. geprueft und
-- ausgeblendet bleiben ihm verwehrt, das sichert der Ausloeser unten.
drop policy if exists trucks_aendern on public.trucks;
create policy trucks_aendern on public.trucks
  for update to authenticated
  using (inhaber = auth.uid() or public.ist_admin())
  with check (inhaber = auth.uid() or public.ist_admin());

drop policy if exists trucks_loeschen on public.trucks;
create policy trucks_loeschen on public.trucks
  for delete to authenticated
  using (inhaber = auth.uid() or public.ist_admin());

-- Pruefung und Sperre entscheidet allein der Betreiber. Ein Truck, der
-- sein eigenes geprueft auf true setzt, laeuft hier auf.
create or replace function public.trucks_schutz()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.ist_admin() then
    if new.geprueft is distinct from old.geprueft
       or new.ausgeblendet is distinct from old.ausgeblendet then
      raise exception 'nicht-erlaubt: Pruefung und Sperre setzt nur der Betreiber';
    end if;
    if new.inhaber is distinct from old.inhaber then
      raise exception 'nicht-erlaubt: Der Inhaber bleibt, wie er ist';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trucks_schutz_trigger on public.trucks;
create trigger trucks_schutz_trigger
  before update on public.trucks
  for each row execute function public.trucks_schutz();

/* ---------- truck_kontakt ---------- */

alter table public.truck_kontakt enable row level security;
revoke all on public.truck_kontakt from anon, authenticated;
grant select, update on public.truck_kontakt to authenticated;

drop policy if exists kontakt_lesen on public.truck_kontakt;
create policy kontakt_lesen on public.truck_kontakt
  for select to authenticated
  using (public.ist_mein_truck(truck_id) or public.ist_admin());

drop policy if exists kontakt_aendern on public.truck_kontakt;
create policy kontakt_aendern on public.truck_kontakt
  for update to authenticated
  using (public.ist_mein_truck(truck_id))
  with check (public.ist_mein_truck(truck_id));

/* ---------- menu_items ---------- */

drop policy if exists menu_lesen on public.menu_items;
create policy menu_lesen on public.menu_items
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.trucks t
      where t.id = menu_items.truck_id
        and ((t.geprueft and not t.ausgeblendet) or t.inhaber = auth.uid() or public.ist_admin())
    )
  );

drop policy if exists menu_schreiben on public.menu_items;
create policy menu_schreiben on public.menu_items
  for all to authenticated
  using (public.ist_mein_truck(truck_id) or public.ist_admin())
  with check (public.ist_mein_truck(truck_id) or public.ist_admin());

/* ---------- daily_menu ---------- */

drop policy if exists tagesmenu_lesen on public.daily_menu;
create policy tagesmenu_lesen on public.daily_menu
  for select to anon, authenticated
  using (true);

-- Nur eigene Gerichte duerfen ins eigene Tagesmenue.
drop policy if exists tagesmenu_schreiben on public.daily_menu;
create policy tagesmenu_schreiben on public.daily_menu
  for all to authenticated
  using (public.ist_mein_truck(truck_id) or public.ist_admin())
  with check (
    (public.ist_mein_truck(truck_id) or public.ist_admin())
    and exists (
      select 1 from public.menu_items m
      where m.id = daily_menu.menu_item_id and m.truck_id = daily_menu.truck_id
    )
  );

/* ---------- spots ---------- */

-- Plaetze sind oeffentlich sichtbar, damit ein Truck sie waehlen kann.
drop policy if exists spots_lesen on public.spots;
create policy spots_lesen on public.spots
  for select to anon, authenticated
  using (true);

drop policy if exists spots_schreiben on public.spots;
create policy spots_schreiben on public.spots
  for all to authenticated
  using (public.ist_admin())
  with check (public.ist_admin());

grant insert, update, delete on public.spots to authenticated;

/* ---------- plan ---------- */

drop policy if exists plan_lesen on public.plan;
create policy plan_lesen on public.plan
  for select to anon, authenticated
  using (true);

-- Eintragen und aendern laeuft ueber public.plan_speichern(), weil dort
-- die Zeiten und der Ort geprueft werden. Loeschen darf der Inhaber
-- direkt, dabei kann nichts schieflaufen.
drop policy if exists plan_loeschen on public.plan;
create policy plan_loeschen on public.plan
  for delete to authenticated
  using (public.ist_mein_truck(truck_id) or public.ist_admin());

/* ---------- orders ---------- */

-- Ein Kunde sieht nur seine eigenen Bestellungen. Ein Truck sieht nur
-- Bestellungen an sich selbst.
drop policy if exists orders_lesen on public.orders;
create policy orders_lesen on public.orders
  for select to authenticated
  using (
    kunde_id = auth.uid()
    or public.ist_mein_truck(truck_id)
    or public.ist_admin()
  );

-- Kein insert und kein update fuer den Client. Preis, Total,
-- Abholnummer und jeder Statuswechsel laufen ueber die Funktionen.

/* ---------- reviews ---------- */

drop policy if exists reviews_lesen on public.reviews;
create policy reviews_lesen on public.reviews
  for select to anon, authenticated
  using (true);

-- Schreiben nur ueber public.bewerten(), das die abgeholte Bestellung
-- prueft.

/* ---------- reports ---------- */

-- Meldungen sieht nur der Betreiber. Wer meldet, sieht die eigene.
drop policy if exists reports_lesen on public.reports;
create policy reports_lesen on public.reports
  for select to authenticated
  using (kunde_id = auth.uid() or public.ist_admin());

-- Angelegt wird nur ueber public.melden(), damit der Truck-Name
-- stimmt und kein erfundener Truck gemeldet werden kann.

drop policy if exists reports_erledigen on public.reports;
create policy reports_erledigen on public.reports
  for update to authenticated
  using (public.ist_admin())
  with check (public.ist_admin());

grant update on public.reports to authenticated;
-- Truckify, Phase 2: Funktionen.
--
-- Hier steht alles, was der Browser nicht entscheiden darf: Preise,
-- Total, Abholnummer, Statuswechsel, Platzvergabe und die Grenze von
-- drei offenen Bestellungen.
--
-- Fehler tragen vorne eine Kennung, die der Client auswertet:
-- nicht-erlaubt, nicht-gefunden, grenze, besetzt, ungueltig.

/* ---------- Konto ---------- */

-- Bestellen, bewerten, melden und einen Truck eintragen geht nur mit
-- einem echten Konto. Ein anonymer Zugang zaehlt nicht, auch wenn er in
-- Supabase einmal eingeschaltet werden sollte.
create or replace function public.hat_konto()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
     and coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'true';
$$;

grant execute on function public.hat_konto() to authenticated;

/* ---------- Truck anlegen ---------- */

-- Ein Truck traegt sich selbst ein. Geprueft wird er spaeter vom
-- Betreiber. Eine Person fuehrt einen Truck.
-- Seit V32 gehoeren Telefon, Name und E-Mail des Inhabers und mindestens
-- ein Gericht mit Preis dazu. Die alte Fassung mit vier Feldern faellt weg.
drop function if exists public.truck_anlegen(text, text, text, text);

-- p_gerichte ist [{ "name": "Margherita", "preis": 15.0, "beschreibung": "" }]
create or replace function public.truck_anlegen(
  p_name         text,
  p_kueche       text,
  p_beschreibung text,
  p_telefon      text,
  p_inhaber_name text,
  p_email        text,
  p_gerichte     jsonb
)
returns public.trucks
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_truck public.trucks;
  v_g jsonb;
  v_name text;
  v_preis numeric;
  v_nr int := 0;
  v_telefon text := btrim(left(coalesce(p_telefon, ''), 30));
  v_email text := lower(btrim(left(coalesce(p_email, ''), 160)));
  v_inhaber text := btrim(left(coalesce(p_inhaber_name, ''), 80));
begin
  if not public.hat_konto() then
    raise exception 'nicht-erlaubt: Nicht angemeldet';
  end if;
  if exists (select 1 from public.trucks t where t.inhaber = auth.uid()) then
    raise exception 'grenze: Es gibt schon einen Truck zu diesem Zugang';
  end if;
  if length(btrim(coalesce(p_name, ''))) < 2 then
    raise exception 'ungueltig: Name des Wägeli fehlt';
  end if;
  if length(v_inhaber) < 2 then
    raise exception 'ungueltig: Dein Name fehlt';
  end if;
  if length(regexp_replace(v_telefon, '[^0-9]', '', 'g')) < 9 then
    raise exception 'ungueltig: Telefonnummer fehlt oder ist zu kurz';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'ungueltig: E-Mail-Adresse stimmt nicht';
  end if;
  if jsonb_typeof(p_gerichte) is distinct from 'array'
     or jsonb_array_length(p_gerichte) < 1 then
    raise exception 'ungueltig: Mindestens ein Gericht mit Preis eintragen';
  end if;
  if jsonb_array_length(p_gerichte) > 40 then
    raise exception 'grenze: Höchstens 40 Gerichte auf einmal';
  end if;

  insert into public.trucks (inhaber, name, kueche, beschreibung, telefon)
  values (
    auth.uid(),
    btrim(left(coalesce(p_name, ''), 60)),
    btrim(left(coalesce(p_kueche, ''), 40)),
    btrim(left(coalesce(p_beschreibung, ''), 500)),
    v_telefon
  )
  returning * into v_truck;

  insert into public.truck_kontakt (truck_id, inhaber_name, email)
  values (v_truck.id, v_inhaber, v_email);

  for v_g in select * from jsonb_array_elements(p_gerichte) loop
    v_name := btrim(left(coalesce(v_g ->> 'name', ''), 80));
    begin
      v_preis := round((v_g ->> 'preis')::numeric, 2);
    exception when others then
      raise exception 'ungueltig: Preis bei «%» stimmt nicht', v_name;
    end;
    if length(v_name) < 2 then
      raise exception 'ungueltig: Ein Gericht hat keinen Namen';
    end if;
    if v_preis is null or v_preis < 0.50 or v_preis > 200 then
      raise exception 'ungueltig: Preis bei «%» muss zwischen CHF 0.50 und CHF 200.00 liegen', v_name;
    end if;
    -- Wie im Portal: ein neues Gericht ist gleich im Angebot von heute.
    with neu as (
      insert into public.menu_items (truck_id, name, beschreibung, preis, sortierung)
      values (v_truck.id, v_name, btrim(left(coalesce(v_g ->> 'beschreibung', ''), 200)), v_preis, v_nr)
      returning id
    )
    insert into public.daily_menu (truck_id, tag, menu_item_id)
    select v_truck.id, public.heute(), neu.id from neu;
    v_nr := v_nr + 1;
  end loop;

  return v_truck;
end;
$$;

/* ---------- Bestellen ---------- */

-- p_posten ist [{ "menu_item_id": "...", "menge": 2 }]. Ein Preis im
-- Aufruf wird nicht gelesen, sondern aus menu_items geholt.
create or replace function public.bestellen(
  p_truck_id  uuid,
  p_posten    jsonb,
  p_abholzeit timestamptz,
  p_vorname   text,
  p_anmerkung text default ''
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kunde    uuid := auth.uid();
  v_truck    public.trucks;
  v_plan     public.plan;
  v_tag      date := public.heute();
  v_zeilen   jsonb := '[]'::jsonb;
  v_total    numeric(8,2) := 0;
  v_stueck   integer := 0;
  v_nummer   integer;
  v_eintrag  jsonb;
  v_posten   public.menu_items;
  v_menge    integer;
  v_von      timestamptz;
  v_bis      timestamptz;
  v_vorname  text;
  v_order    public.orders;
begin
  if not public.hat_konto() then
    raise exception 'nicht-erlaubt: Nicht angemeldet';
  end if;

  select * into v_truck from public.trucks t
   where t.id = p_truck_id and t.geprueft and not t.ausgeblendet;
  if not found then
    raise exception 'nicht-gefunden: Truck nicht gefunden';
  end if;
  if not v_truck.vorbestellung then
    raise exception 'nicht-erlaubt: Dieser Truck nimmt keine Vorbestellungen';
  end if;

  -- Hoechstens drei offene Bestellungen je Person.
  if (select count(*) from public.orders o
       where o.kunde_id = v_kunde
         and o.status in ('neu', 'angenommen', 'bereit')) >= 3 then
    raise exception 'grenze: Mehr als drei offene Bestellungen sind nicht moeglich';
  end if;

  if jsonb_typeof(p_posten) is distinct from 'array'
     or jsonb_array_length(p_posten) = 0 then
    raise exception 'ungueltig: Die Bestellung ist leer';
  end if;

  for v_eintrag in select * from jsonb_array_elements(p_posten) loop
    v_menge := floor(coalesce((v_eintrag ->> 'menge')::numeric, 0));
    if v_menge < 1 or v_menge > 20 then
      raise exception 'ungueltig: Menge muss zwischen 1 und 20 liegen';
    end if;

    select * into v_posten from public.menu_items m
     where m.id = (v_eintrag ->> 'menu_item_id')::uuid
       and m.truck_id = v_truck.id;
    if not found then
      raise exception 'nicht-gefunden: Gericht nicht gefunden';
    end if;
    if not v_posten.verfuegbar then
      raise exception 'ungueltig: % ist heute nicht im Angebot', v_posten.name;
    end if;
    if not exists (
      select 1 from public.daily_menu d
       where d.truck_id = v_truck.id and d.tag = v_tag and d.menu_item_id = v_posten.id
    ) then
      raise exception 'ungueltig: % ist heute nicht im Angebot', v_posten.name;
    end if;

    -- Der Preis kommt aus der Datenbank, nie aus dem Aufruf.
    v_zeilen := v_zeilen || jsonb_build_object(
      'menu_item_id', v_posten.id,
      'name',         v_posten.name,
      'menge',        v_menge,
      'preis',        v_posten.preis
    );
    v_total  := v_total + v_posten.preis * v_menge;
    v_stueck := v_stueck + v_menge;
  end loop;

  if v_stueck > 40 then
    raise exception 'grenze: Zu viele Positionen';
  end if;

  select * into v_plan from public.plan p
   where p.truck_id = v_truck.id and p.tag = v_tag;
  if not found then
    raise exception 'ungueltig: Der Truck steht heute nirgends';
  end if;
  if v_plan.ausverkauft then
    raise exception 'ungueltig: Der Truck ist fuer heute ausverkauft';
  end if;

  if p_abholzeit is null then
    raise exception 'ungueltig: Abholzeit fehlt';
  end if;
  v_von := (v_tag + v_plan.von) at time zone 'Europe/Zurich';
  v_bis := (v_tag + v_plan.bis) at time zone 'Europe/Zurich';
  if p_abholzeit < v_von or p_abholzeit > v_bis then
    raise exception 'ungueltig: Abholzeit liegt ausserhalb der Standzeit';
  end if;
  if p_abholzeit < now() - interval '1 minute' then
    raise exception 'ungueltig: Abholzeit liegt in der Vergangenheit';
  end if;

  v_vorname := btrim(left(coalesce(p_vorname, ''), 40));
  if length(v_vorname) < 2 then
    raise exception 'ungueltig: Vorname fehlt';
  end if;

  -- Abholnummer je Truck und Tag. Der eindeutige Index faengt ab, wenn
  -- zwei Bestellungen im selben Augenblick ankommen.
  for i in 1..5 loop
    select coalesce(max(o.nummer), 100) + 1 into v_nummer
      from public.orders o
     where o.truck_id = v_truck.id and o.tag = v_tag;

    begin
      insert into public.orders (
        kunde_id, truck_id, truck_name, tag, posten, total,
        abholzeit, vorname, anmerkung, nummer, status, verlauf
      ) values (
        v_kunde, v_truck.id, v_truck.name, v_tag, v_zeilen, v_total,
        p_abholzeit, v_vorname, btrim(left(coalesce(p_anmerkung, ''), 200)),
        v_nummer, 'neu',
        jsonb_build_array(jsonb_build_object('status', 'neu', 'zeit', now()))
      )
      returning * into v_order;
      return v_order;
    exception when unique_violation then
      -- Nummer war schon weg, gleich noch einmal.
    end;
  end loop;

  raise exception 'besetzt: Bestellung konnte nicht angelegt werden, bitte noch einmal';
end;
$$;

/* ---------- Status ---------- */

-- Erlaubte Wechsel, genau wie im Datenmodul:
--   neu        -> angenommen, abgelehnt
--   angenommen -> bereit, abgelehnt
--   bereit     -> abgeholt
create or replace function public.status_setzen(p_id uuid, p_neu public.bestellstatus)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  select * into v_order from public.orders o where o.id = p_id;
  if not found then
    raise exception 'nicht-gefunden: Bestellung nicht gefunden';
  end if;
  if not (public.ist_mein_truck(v_order.truck_id) or public.ist_admin()) then
    raise exception 'nicht-erlaubt: Nur Bestellungen am eigenen Truck';
  end if;

  if not (
       (v_order.status = 'neu'        and p_neu in ('angenommen', 'abgelehnt'))
    or (v_order.status = 'angenommen' and p_neu in ('bereit', 'abgelehnt'))
    or (v_order.status = 'bereit'     and p_neu = 'abgeholt')
  ) then
    raise exception 'ungueltig: Wechsel von % zu % ist nicht erlaubt', v_order.status, p_neu;
  end if;

  update public.orders o
     set status  = p_neu,
         verlauf = o.verlauf || jsonb_build_object('status', p_neu, 'zeit', now())
   where o.id = p_id
  returning * into v_order;

  return v_order;
end;
$$;

-- Der Kunde storniert nur seine eigene, und nur solange sie nicht
-- bereit ist.
create or replace function public.stornieren(p_id uuid)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  select * into v_order from public.orders o where o.id = p_id;
  if not found then
    raise exception 'nicht-gefunden: Bestellung nicht gefunden';
  end if;
  if v_order.kunde_id is distinct from auth.uid() then
    raise exception 'nicht-erlaubt: Nur eigene Bestellungen';
  end if;
  if v_order.status not in ('neu', 'angenommen') then
    raise exception 'ungueltig: Diese Bestellung kann nicht mehr storniert werden';
  end if;

  update public.orders o
     set status  = 'storniert',
         verlauf = o.verlauf || jsonb_build_object('status', 'storniert', 'zeit', now())
   where o.id = p_id
  returning * into v_order;

  return v_order;
end;
$$;

/* ---------- Standort eines Trucks ---------- */

-- Entweder p_spot_id oder Adresse mit Koordinaten. Pro Platz und Tag
-- nur ein Truck, das sichert zusaetzlich der eindeutige Index.
create or replace function public.plan_speichern(
  p_truck_id    uuid,
  p_tag         date,
  p_von         time,
  p_bis         time,
  p_spot_id     uuid default null,
  p_adresse     text default null,
  p_lat         double precision default null,
  p_lon         double precision default null,
  p_ausverkauft boolean default false
)
returns public.plan
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_spot    public.spots;
  v_adresse text;
  v_lat     double precision;
  v_lon     double precision;
  v_plan    public.plan;
begin
  if not (public.ist_mein_truck(p_truck_id) or public.ist_admin()) then
    raise exception 'nicht-erlaubt: Fremde Trucks koennen nicht geaendert werden';
  end if;
  if p_tag is null or p_tag < public.heute() then
    raise exception 'ungueltig: Der Tag liegt in der Vergangenheit';
  end if;
  if p_von is null or p_bis is null or p_bis <= p_von then
    raise exception 'ungueltig: Bis muss nach Von liegen';
  end if;

  if p_spot_id is not null then
    select * into v_spot from public.spots s where s.id = p_spot_id;
    if not found then
      raise exception 'nicht-gefunden: Platz nicht gefunden';
    end if;
    if exists (
      select 1 from public.plan p
       where p.spot_id = v_spot.id and p.tag = p_tag and p.truck_id <> p_truck_id
    ) then
      raise exception 'besetzt: Dieser Platz ist an diesem Tag schon vergeben';
    end if;
    v_adresse := v_spot.adresse;
    v_lat     := v_spot.lat;
    v_lon     := v_spot.lon;
  else
    v_adresse := btrim(left(coalesce(p_adresse, ''), 160));
    if length(v_adresse) < 4 then
      raise exception 'ungueltig: Adresse fehlt';
    end if;
    v_lat := p_lat;
    v_lon := p_lon;
    if v_lat is null or v_lon is null
       or v_lat < 45.6 or v_lat > 47.9 or v_lon < 5.8 or v_lon > 10.6 then
      raise exception 'ungueltig: Der Ort liegt nicht in der Schweiz';
    end if;
  end if;

  insert into public.plan (truck_id, tag, spot_id, adresse, lat, lon, von, bis, ausverkauft)
  values (p_truck_id, p_tag, p_spot_id, v_adresse, v_lat, v_lon, p_von, p_bis, coalesce(p_ausverkauft, false))
  on conflict (truck_id, tag) do update
    set spot_id     = excluded.spot_id,
        adresse     = excluded.adresse,
        lat         = excluded.lat,
        lon         = excluded.lon,
        von         = excluded.von,
        bis         = excluded.bis,
        ausverkauft = excluded.ausverkauft
  returning * into v_plan;

  return v_plan;
exception when unique_violation then
  raise exception 'besetzt: Dieser Platz ist an diesem Tag schon vergeben';
end;
$$;

/* ---------- Bewerten ---------- */

-- Nur nach einer abgeholten Bestellung, und nur eine je Person und Truck.
create or replace function public.bewerten(
  p_truck_id uuid,
  p_sterne   smallint,
  p_text     text default ''
)
returns public.reviews
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review public.reviews;
begin
  if not public.hat_konto() then
    raise exception 'nicht-erlaubt: Nicht angemeldet';
  end if;
  if p_sterne is null or p_sterne < 1 or p_sterne > 5 then
    raise exception 'ungueltig: Sterne von 1 bis 5';
  end if;
  if not exists (
    select 1 from public.orders o
     where o.kunde_id = auth.uid() and o.truck_id = p_truck_id and o.status = 'abgeholt'
  ) then
    raise exception 'nicht-erlaubt: Bewerten erst nach einer abgeholten Bestellung';
  end if;

  insert into public.reviews (truck_id, kunde_id, sterne, text)
  values (p_truck_id, auth.uid(), p_sterne, btrim(left(coalesce(p_text, ''), 400)))
  on conflict (truck_id, kunde_id) do update
    set sterne = excluded.sterne,
        text   = excluded.text,
        zeit   = now()
  returning * into v_review;

  return v_review;
end;
$$;

/* ---------- Melden ---------- */

-- Ein Kunde meldet einen Truck. Der Name wird mitgeschrieben, damit die
-- Meldung lesbar bleibt, auch wenn es den Truck spaeter nicht mehr gibt.
create or replace function public.melden(
  p_truck_id uuid,
  p_grund    text,
  p_text     text default ''
)
returns public.reports
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name   text;
  v_grund  text;
  v_report public.reports;
begin
  if not public.hat_konto() then
    raise exception 'nicht-erlaubt: Nicht angemeldet';
  end if;

  select t.name into v_name from public.trucks t where t.id = p_truck_id;
  if not found then
    raise exception 'nicht-gefunden: Truck nicht gefunden';
  end if;

  v_grund := btrim(left(coalesce(p_grund, ''), 60));
  if length(v_grund) < 2 then
    raise exception 'ungueltig: Grund fehlt';
  end if;

  -- Hoechstens zehn offene Meldungen je Person, damit niemand die
  -- Verwaltung zuschuettet.
  if (select count(*) from public.reports r
       where r.kunde_id = auth.uid() and not r.erledigt) >= 10 then
    raise exception 'grenze: Zu viele offene Meldungen';
  end if;

  insert into public.reports (truck_id, truck_name, kunde_id, grund, text)
  values (p_truck_id, v_name, auth.uid(), v_grund, btrim(left(coalesce(p_text, ''), 400)))
  returning * into v_report;

  return v_report;
end;
$$;

/* ---------- Wer darf was aufrufen ---------- */

revoke all on function public.heute() from public;
grant execute on function public.heute() to anon, authenticated;

revoke all on function public.truck_anlegen(text, text, text, text, text, text, jsonb) from public;
revoke all on function public.bestellen(uuid, jsonb, timestamptz, text, text) from public;
revoke all on function public.status_setzen(uuid, public.bestellstatus) from public;
revoke all on function public.stornieren(uuid) from public;
revoke all on function public.plan_speichern(uuid, date, time, time, uuid, text, double precision, double precision, boolean) from public;
revoke all on function public.bewerten(uuid, smallint, text) from public;
revoke all on function public.melden(uuid, text, text) from public;

grant execute on function public.truck_anlegen(text, text, text, text, text, text, jsonb) to authenticated;
grant execute on function public.bestellen(uuid, jsonb, timestamptz, text, text) to authenticated;
grant execute on function public.status_setzen(uuid, public.bestellstatus) to authenticated;
grant execute on function public.stornieren(uuid) to authenticated;
grant execute on function public.plan_speichern(uuid, date, time, time, uuid, text, double precision, double precision, boolean) to authenticated;
grant execute on function public.bewerten(uuid, smallint, text) to authenticated;
grant execute on function public.melden(uuid, text, text) to authenticated;
-- Truckify, Phase 2: Bilder.
--
-- Ein oeffentlicher Eimer, ein Ordner je Truck. Der Pfad lautet
-- immer <truck_id>/<dateiname>. Wer den Truck fuehrt, schreibt in
-- seinen Ordner und in keinen anderen.
--
-- Das Bild wird im Browser neu gerechnet, bevor es hochgeht. Das
-- entfernt den Aufnahmeort und begrenzt die Groesse.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'truck-fotos', 'truck-fotos', true, 2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Der erste Teil des Pfades ist die Truck-Kennung.
create or replace function public.foto_ordner_gehoert_mir(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  begin
    v_id := (storage.foldername(p_name))[1]::uuid;
  exception when others then
    return false;
  end;
  return public.ist_mein_truck(v_id) or public.ist_admin();
end;
$$;

revoke all on function public.foto_ordner_gehoert_mir(text) from public;
grant execute on function public.foto_ordner_gehoert_mir(text) to authenticated;

drop policy if exists truck_fotos_lesen on storage.objects;
create policy truck_fotos_lesen on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'truck-fotos');

drop policy if exists truck_fotos_schreiben on storage.objects;
create policy truck_fotos_schreiben on storage.objects
  for insert to authenticated
  with check (bucket_id = 'truck-fotos' and public.foto_ordner_gehoert_mir(name));

drop policy if exists truck_fotos_ersetzen on storage.objects;
create policy truck_fotos_ersetzen on storage.objects
  for update to authenticated
  using (bucket_id = 'truck-fotos' and public.foto_ordner_gehoert_mir(name))
  with check (bucket_id = 'truck-fotos' and public.foto_ordner_gehoert_mir(name));

drop policy if exists truck_fotos_loeschen on storage.objects;
create policy truck_fotos_loeschen on storage.objects
  for delete to authenticated
  using (bucket_id = 'truck-fotos' and public.foto_ordner_gehoert_mir(name));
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
