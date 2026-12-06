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
