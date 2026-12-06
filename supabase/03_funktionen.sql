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
