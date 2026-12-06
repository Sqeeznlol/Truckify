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
