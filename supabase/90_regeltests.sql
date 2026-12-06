-- Truckify: Regeltests fuer die Datenbank.
--
-- Prueft genau das, was CLAUDE.md vor jeder Veroeffentlichung verlangt:
-- fremden Truck aendern, fremde Bestellung lesen, Preis faelschen,
-- Platz doppelt buchen, dazu die uebrigen Grenzen.
--
-- Im SQL Editor ausfuehren. Am Ende steht eine Zeile je Pruefung.
-- Die Testdaten werden am Schluss wieder entfernt.
--
-- Nur Fantasiedaten, keine echten Personen.

do $$
declare
  v_anna     uuid;  -- Kundin
  v_beat     uuid;  -- Kunde
  v_clara    uuid;  -- fuehrt Truck A
  v_dani     uuid;  -- fuehrt Truck B
  v_truck_a  uuid;
  v_truck_b  uuid;
  v_gericht  uuid;
  v_spot     uuid;
  v_order    uuid;
  v_zahl     integer;
  v_total    numeric;
  v_text     text;
  v_ok       integer := 0;
  v_fehl     integer := 0;

  procedure_marker text;

  -- Erwartet einen Fehler mit dieser Kennung am Anfang.
  function_marker text;
begin
  -- Aufraeumen, falls ein frueherer Lauf haengen blieb.
  delete from auth.users where email like '%@truckify-test.invalid';

  -- Echtes Supabase setzt auf auth.users.id keinen Default, darum hier
  -- von Hand erzeugen (anders als beim nachgebauten Schema fuer lokale
  -- Tests).
  insert into auth.users (id, email) values (gen_random_uuid(), 'anna@truckify-test.invalid')  returning id into v_anna;
  insert into auth.users (id, email) values (gen_random_uuid(), 'beat@truckify-test.invalid')  returning id into v_beat;
  insert into auth.users (id, email) values (gen_random_uuid(), 'clara@truckify-test.invalid') returning id into v_clara;
  insert into auth.users (id, email) values (gen_random_uuid(), 'dani@truckify-test.invalid')  returning id into v_dani;

  raise notice '--- Aufbau ---';

  -- Clara legt Truck A an, Dani Truck B.
  perform set_config('request.jwt.claim.sub', v_clara::text, true);
  perform set_config('request.jwt.claim.email', 'clara@truckify-test.invalid', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  v_truck_a := (public.truck_anlegen('Testtruck A', 'Burger', '', '041 000 00 00', 'Test Person', 'test@beispiel.invalid', '[{"name":"Testgericht","preis":10}]'::jsonb)).id;

  perform set_config('request.jwt.claim.sub', v_dani::text, true);
  perform set_config('request.jwt.claim.email', 'dani@truckify-test.invalid', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  v_truck_b := (public.truck_anlegen('Testtruck B', 'Pizza', '', '041 000 00 00', 'Test Person', 'test@beispiel.invalid', '[{"name":"Testgericht","preis":10}]'::jsonb)).id;

  -- Der Betreiber prueft beide frei und legt einen Platz an.
  insert into public.admins (email) values ('chefin@truckify-test.invalid')
    on conflict do nothing;
  perform set_config('request.jwt.claim.email', 'chefin@truckify-test.invalid', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  update public.trucks set geprueft = true where id in (v_truck_a, v_truck_b);
  insert into public.spots (adresse, art, personen, strom, lat, lon)
    values ('Teststrasse 1, 6300 Zug', 'baustelle', 50, true, 47.168, 8.516)
    returning id into v_spot;

  -- Clara legt ein Gericht an und stellt es ins Tagesmenue.
  perform set_config('request.jwt.claim.sub', v_clara::text, true);
  perform set_config('request.jwt.claim.email', 'clara@truckify-test.invalid', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  insert into public.menu_items (truck_id, name, preis)
    values (v_truck_a, 'Testburger', 12.50) returning id into v_gericht;
  insert into public.daily_menu (truck_id, tag, menu_item_id)
    values (v_truck_a, public.heute(), v_gericht);
  perform public.plan_speichern(v_truck_a, public.heute(), '08:00', '23:59', v_spot);

  raise notice '--- Pruefungen ---';

  /* 1. Fremden Truck aendern */
  perform set_config('request.jwt.claim.sub', v_dani::text, true);
  perform set_config('request.jwt.claim.email', 'dani@truckify-test.invalid', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  set local role authenticated;
  update public.trucks set name = 'Gekapert' where id = v_truck_a;
  get diagnostics v_zahl = row_count;
  reset role;
  if v_zahl = 0 then
    v_ok := v_ok + 1; raise notice 'OK   Fremden Truck aendern scheitert';
  else
    v_fehl := v_fehl + 1; raise warning 'FEHLT Fremder Truck liess sich aendern';
  end if;

  /* 2. Truck setzt sich selbst auf geprueft */
  perform set_config('request.jwt.claim.sub', v_dani::text, true);
  begin
    set local role authenticated;
    update public.trucks set geprueft = true, ausgeblendet = false where id = v_truck_b;
    reset role;
    -- geprueft war schon true, deshalb zusaetzlich der Gegenversuch:
    set local role authenticated;
    update public.trucks set ausgeblendet = true where id = v_truck_b;
    reset role;
    v_fehl := v_fehl + 1; raise warning 'FEHLT Truck konnte seine Sperre selbst setzen';
  exception when others then
    reset role;
    if sqlerrm like 'nicht-erlaubt%' then
      v_ok := v_ok + 1; raise notice 'OK   Pruefung und Sperre setzt nur der Betreiber';
    else
      v_fehl := v_fehl + 1; raise warning 'FEHLT Falscher Fehler: %', sqlerrm;
    end if;
  end;

  /* 3. Preis faelschen: der Aufruf nennt 1.00, die Datenbank rechnet 25.00 */
  perform set_config('request.jwt.claim.sub', v_anna::text, true);
  perform set_config('request.jwt.claim.email', 'anna@truckify-test.invalid', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  v_order := (public.bestellen(
    v_truck_a,
    jsonb_build_array(jsonb_build_object('menu_item_id', v_gericht, 'menge', 2, 'preis', 1.00)),
    now() + interval '30 minutes',
    'Anna'
  )).id;
  select total into v_total from public.orders where id = v_order;
  if v_total = 25.00 then
    v_ok := v_ok + 1; raise notice 'OK   Gefaelschter Preis wird nicht uebernommen (Total %)', v_total;
  else
    v_fehl := v_fehl + 1; raise warning 'FEHLT Total ist % statt 25.00', v_total;
  end if;

  /* 4. Fremde Bestellung lesen */
  perform set_config('request.jwt.claim.sub', v_beat::text, true);
  perform set_config('request.jwt.claim.email', 'beat@truckify-test.invalid', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  set local role authenticated;
  select count(*) into v_zahl from public.orders where id = v_order;
  reset role;
  if v_zahl = 0 then
    v_ok := v_ok + 1; raise notice 'OK   Fremde Bestellung ist nicht lesbar';
  else
    v_fehl := v_fehl + 1; raise warning 'FEHLT Fremde Bestellung war lesbar';
  end if;

  /* 5. Der Truck sieht die Bestellung an sich */
  perform set_config('request.jwt.claim.sub', v_clara::text, true);
  perform set_config('request.jwt.claim.email', 'clara@truckify-test.invalid', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  set local role authenticated;
  select count(*) into v_zahl from public.orders where id = v_order;
  reset role;
  if v_zahl = 1 then
    v_ok := v_ok + 1; raise notice 'OK   Der Truck sieht die Bestellung an sich';
  else
    v_fehl := v_fehl + 1; raise warning 'FEHLT Der Truck sieht seine eigene Bestellung nicht';
  end if;

  /* 6. Bestellung von Hand einfuegen */
  perform set_config('request.jwt.claim.sub', v_anna::text, true);
  begin
    set local role authenticated;
    insert into public.orders (kunde_id, truck_id, truck_name, tag, posten, total, abholzeit, vorname, nummer)
      values (v_anna, v_truck_a, 'Testtruck A', public.heute(),
              '[{"name":"Gratis","menge":1,"preis":0.01}]'::jsonb, 0.01,
              now() + interval '1 hour', 'Anna', 999);
    reset role;
    v_fehl := v_fehl + 1; raise warning 'FEHLT Bestellung liess sich von Hand einfuegen';
  exception when others then
    reset role;
    v_ok := v_ok + 1; raise notice 'OK   Bestellung von Hand einfuegen scheitert';
  end;

  /* 7. Fremder setzt den Status */
  perform set_config('request.jwt.claim.sub', v_dani::text, true);
  perform set_config('request.jwt.claim.email', 'dani@truckify-test.invalid', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  begin
    perform public.status_setzen(v_order, 'bereit');
    v_fehl := v_fehl + 1; raise warning 'FEHLT Fremder konnte den Status setzen';
  exception when others then
    if sqlerrm like 'nicht-erlaubt%' then
      v_ok := v_ok + 1; raise notice 'OK   Fremder kann den Status nicht setzen';
    else
      v_fehl := v_fehl + 1; raise warning 'FEHLT Falscher Fehler: %', sqlerrm;
    end if;
  end;

  /* 8. Statuswechsel ueberspringen */
  perform set_config('request.jwt.claim.sub', v_clara::text, true);
  perform set_config('request.jwt.claim.email', 'clara@truckify-test.invalid', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  begin
    perform public.status_setzen(v_order, 'abgeholt');
    v_fehl := v_fehl + 1; raise warning 'FEHLT Sprung von neu zu abgeholt war moeglich';
  exception when others then
    if sqlerrm like 'ungueltig%' then
      v_ok := v_ok + 1; raise notice 'OK   Sprung von neu zu abgeholt scheitert';
    else
      v_fehl := v_fehl + 1; raise warning 'FEHLT Falscher Fehler: %', sqlerrm;
    end if;
  end;

  /* 9. Platz doppelt buchen */
  perform set_config('request.jwt.claim.sub', v_dani::text, true);
  perform set_config('request.jwt.claim.email', 'dani@truckify-test.invalid', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  begin
    perform public.plan_speichern(v_truck_b, public.heute(), '09:00', '18:00', v_spot);
    v_fehl := v_fehl + 1; raise warning 'FEHLT Platz liess sich doppelt buchen';
  exception when others then
    if sqlerrm like 'besetzt%' then
      v_ok := v_ok + 1; raise notice 'OK   Platz doppelt buchen scheitert';
    else
      v_fehl := v_fehl + 1; raise warning 'FEHLT Falscher Fehler: %', sqlerrm;
    end if;
  end;

  /* 10. Standort ausserhalb der Schweiz */
  begin
    perform public.plan_speichern(v_truck_b, public.heute(), '09:00', '18:00',
                                  null, 'Irgendwo in Bayern', 48.9, 11.5);
    v_fehl := v_fehl + 1; raise warning 'FEHLT Standort ausserhalb der Schweiz war moeglich';
  exception when others then
    if sqlerrm like 'ungueltig%' then
      v_ok := v_ok + 1; raise notice 'OK   Standort ausserhalb der Schweiz scheitert';
    else
      v_fehl := v_fehl + 1; raise warning 'FEHLT Falscher Fehler: %', sqlerrm;
    end if;
  end;

  /* 11. Abholzeit ausserhalb der Standzeit */
  perform set_config('request.jwt.claim.sub', v_anna::text, true);
  perform set_config('request.jwt.claim.email', 'anna@truckify-test.invalid', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  begin
    perform public.bestellen(
      v_truck_a,
      jsonb_build_array(jsonb_build_object('menu_item_id', v_gericht, 'menge', 1)),
      (public.heute() + interval '1 day' + interval '3 hours')::timestamptz,
      'Anna');
    v_fehl := v_fehl + 1; raise warning 'FEHLT Abholzeit ausserhalb der Standzeit war moeglich';
  exception when others then
    if sqlerrm like 'ungueltig%' then
      v_ok := v_ok + 1; raise notice 'OK   Abholzeit ausserhalb der Standzeit scheitert';
    else
      v_fehl := v_fehl + 1; raise warning 'FEHLT Falscher Fehler: %', sqlerrm;
    end if;
  end;

  /* 12. Gericht eines fremden Trucks bestellen */
  begin
    perform public.bestellen(
      v_truck_b,
      jsonb_build_array(jsonb_build_object('menu_item_id', v_gericht, 'menge', 1)),
      now() + interval '30 minutes',
      'Anna');
    v_fehl := v_fehl + 1; raise warning 'FEHLT Fremdes Gericht liess sich bestellen';
  exception when others then
    v_ok := v_ok + 1; raise notice 'OK   Fremdes Gericht bestellen scheitert';
  end;

  /* 13. Mehr als drei offene Bestellungen */
  begin
    for i in 1..3 loop
      perform public.bestellen(
        v_truck_a,
        jsonb_build_array(jsonb_build_object('menu_item_id', v_gericht, 'menge', 1)),
        now() + interval '40 minutes',
        'Anna');
    end loop;
    v_fehl := v_fehl + 1; raise warning 'FEHLT Vierte offene Bestellung war moeglich';
  exception when others then
    if sqlerrm like 'grenze%' then
      v_ok := v_ok + 1; raise notice 'OK   Mehr als drei offene Bestellungen scheitern';
    else
      v_fehl := v_fehl + 1; raise warning 'FEHLT Falscher Fehler: %', sqlerrm;
    end if;
  end;

  /* 14. Bewerten ohne abgeholte Bestellung */
  begin
    perform public.bewerten(v_truck_a, 5::smallint, 'Super');
    v_fehl := v_fehl + 1; raise warning 'FEHLT Bewerten ohne Abholung war moeglich';
  exception when others then
    if sqlerrm like 'nicht-erlaubt%' then
      v_ok := v_ok + 1; raise notice 'OK   Bewerten ohne abgeholte Bestellung scheitert';
    else
      v_fehl := v_fehl + 1; raise warning 'FEHLT Falscher Fehler: %', sqlerrm;
    end if;
  end;

  /* 15. Zweiter Truck auf denselben Zugang */
  perform set_config('request.jwt.claim.sub', v_clara::text, true);
  perform set_config('request.jwt.claim.email', 'clara@truckify-test.invalid', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  begin
    perform public.truck_anlegen('Noch ein Truck', '', '', '041 000 00 00', 'Test Person', 'test@beispiel.invalid', '[{"name":"Testgericht","preis":10}]'::jsonb);
    v_fehl := v_fehl + 1; raise warning 'FEHLT Zweiter Truck auf demselben Zugang war moeglich';
  exception when others then
    if sqlerrm like 'grenze%' then
      v_ok := v_ok + 1; raise notice 'OK   Zweiter Truck auf demselben Zugang scheitert';
    else
      v_fehl := v_fehl + 1; raise warning 'FEHLT Falscher Fehler: %', sqlerrm;
    end if;
  end;

  /* 16. Fremdes Gericht ins eigene Tagesmenue */
  perform set_config('request.jwt.claim.sub', v_dani::text, true);
  perform set_config('request.jwt.claim.email', 'dani@truckify-test.invalid', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  begin
    set local role authenticated;
    insert into public.daily_menu (truck_id, tag, menu_item_id)
      values (v_truck_b, public.heute(), v_gericht);
    reset role;
    v_fehl := v_fehl + 1; raise warning 'FEHLT Fremdes Gericht kam ins eigene Tagesmenue';
  exception when others then
    reset role;
    v_ok := v_ok + 1; raise notice 'OK   Fremdes Gericht im eigenen Tagesmenue scheitert';
  end;

  /* 17. Meldungen sieht nur der Betreiber */
  perform set_config('request.jwt.claim.sub', v_anna::text, true);
  perform set_config('request.jwt.claim.email', 'anna@truckify-test.invalid', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  perform public.melden(v_truck_a, 'Test', 'Nur eine Pruefung');

  -- Von Hand einfuegen muss scheitern.
  begin
    set local role authenticated;
    insert into public.reports (truck_id, kunde_id, grund) values (v_truck_a, v_anna, 'Direkt');
    reset role;
    v_fehl := v_fehl + 1; raise warning 'FEHLT Meldung liess sich von Hand einfuegen';
  exception when others then
    reset role;
    v_ok := v_ok + 1; raise notice 'OK   Meldung von Hand einfuegen scheitert';
  end;

  perform set_config('request.jwt.claim.sub', v_beat::text, true);
  perform set_config('request.jwt.claim.email', 'beat@truckify-test.invalid', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  set local role authenticated;
  select count(*) into v_zahl from public.reports;
  reset role;
  if v_zahl = 0 then
    v_ok := v_ok + 1; raise notice 'OK   Fremde Meldungen sind nicht lesbar';
  else
    v_fehl := v_fehl + 1; raise warning 'FEHLT Fremde Meldungen waren lesbar';
  end if;

  /* 18. Ungeprüfter Truck ist fuer Gaeste unsichtbar */
  perform set_config('request.jwt.claim.email', 'chefin@truckify-test.invalid', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  update public.trucks set geprueft = false where id = v_truck_b;
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.email', '', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  set local role anon;
  select count(*) into v_zahl from public.trucks where id = v_truck_b;
  reset role;
  if v_zahl = 0 then
    v_ok := v_ok + 1; raise notice 'OK   Ungeprüfter Truck bleibt unsichtbar';
  else
    v_fehl := v_fehl + 1; raise warning 'FEHLT Ungeprüfter Truck war sichtbar';
  end if;

  /* 19. Foto in fremden Ordner legen */
  perform set_config('request.jwt.claim.sub', v_dani::text, true);
  perform set_config('request.jwt.claim.email', 'dani@truckify-test.invalid', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  begin
    set local role authenticated;
    insert into storage.objects (bucket_id, name, owner)
      values ('truck-fotos', v_truck_a::text || '/gekapert.jpg', v_dani);
    reset role;
    v_fehl := v_fehl + 1; raise warning 'FEHLT Foto landete im fremden Ordner';
  exception when others then
    reset role;
    v_ok := v_ok + 1; raise notice 'OK   Foto in fremdem Ordner scheitert';
  end;

  /* 20. Eigener Ordner geht */
  begin
    set local role authenticated;
    insert into storage.objects (bucket_id, name, owner)
      values ('truck-fotos', v_truck_b::text || '/eigen.jpg', v_dani);
    reset role;
    v_ok := v_ok + 1; raise notice 'OK   Foto im eigenen Ordner geht';
  exception when others then
    reset role;
    v_fehl := v_fehl + 1; raise warning 'FEHLT Eigener Ordner war gesperrt: %', sqlerrm;
  end;

  /* 21. Push: Anmeldung haengt am eigenen Zugang */
  perform set_config('request.jwt.claim.sub', v_anna::text, true);
  perform set_config('request.jwt.claim.email', 'anna@truckify-test.invalid', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  begin
    set local role authenticated;
    perform public.push_anmelden('https://push.test.invalid/anna', 'schluessel-anna', 'auth-anna', 'Pruefung');
    reset role;
    select count(*) into v_zahl from public.push_abos
      where endpunkt = 'https://push.test.invalid/anna' and nutzer_id = v_anna;
    if v_zahl = 1 then
      v_ok := v_ok + 1; raise notice 'OK   Push-Anmeldung haengt am eigenen Zugang';
    else
      v_fehl := v_fehl + 1; raise warning 'FEHLT Push-Anmeldung fehlt oder haengt falsch';
    end if;
  exception when others then
    reset role;
    v_fehl := v_fehl + 1; raise warning 'FEHLT Push-Anmeldung scheiterte: %', sqlerrm;
  end;

  /* 22. Fremde Push-Adressen sind nicht lesbar */
  perform set_config('request.jwt.claim.sub', v_beat::text, true);
  perform set_config('request.jwt.claim.email', 'beat@truckify-test.invalid', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  begin
    set local role authenticated;
    select count(*) into v_zahl from public.push_abos;
    reset role;
    if v_zahl = 0 then
      v_ok := v_ok + 1; raise notice 'OK   Fremde Push-Adressen sind nicht lesbar';
    else
      v_fehl := v_fehl + 1; raise warning 'FEHLT Fremde Push-Adressen waren lesbar';
    end if;
  exception when others then
    reset role;
    v_ok := v_ok + 1; raise notice 'OK   Fremde Push-Adressen sind nicht lesbar';
  end;

  /* 23. Meldungen verschickt nur die Datenbank, nicht der Client */
  begin
    set local role authenticated;
    perform public.push_senden(array[v_anna], 'Test', 'Test', '/');
    reset role;
    v_fehl := v_fehl + 1; raise warning 'FEHLT Ein Zugang konnte Meldungen verschicken';
  exception when others then
    reset role;
    v_ok := v_ok + 1; raise notice 'OK   Meldungen verschickt nur die Datenbank';
  end;

  /* 24. Freigabe fuer Turnstile schreibt nur der Dienstschluessel */
  if to_regclass('public.turnstile_frei') is null then
    raise notice 'OHNE 06_turnstile.sql ist nicht eingespielt, zwei Pruefungen entfallen';
  else
    perform set_config('request.jwt.claim.sub', v_anna::text, true);
    begin
      set local role authenticated;
      insert into public.turnstile_frei (nutzer_id, bis)
        values (v_anna, now() + interval '1 hour');
      reset role;
      v_fehl := v_fehl + 1; raise warning 'FEHLT Ein Zugang konnte sich selbst freigeben';
    exception when others then
      reset role;
      v_ok := v_ok + 1; raise notice 'OK   Freigabe schreibt nur der Dienstschluessel';
    end;

    /* 25. Fremde Freigaben sind nicht lesbar */
    insert into public.turnstile_frei (nutzer_id, bis)
      values (v_beat, now() + interval '1 hour')
      on conflict (nutzer_id) do update set bis = excluded.bis;
    begin
      set local role authenticated;
      select count(*) into v_zahl from public.turnstile_frei;
      reset role;
      if v_zahl = 0 then
        v_ok := v_ok + 1; raise notice 'OK   Fremde Freigaben sind nicht lesbar';
      else
        v_fehl := v_fehl + 1; raise warning 'FEHLT Fremde Freigaben waren lesbar';
      end if;
    exception when others then
      reset role;
      v_ok := v_ok + 1; raise notice 'OK   Fremde Freigaben sind nicht lesbar';
    end;
  end if;

  /* 27. Name und E-Mail eines fremden Inhabers sind nicht lesbar */
  perform set_config('request.jwt.claim.sub', v_dani::text, true);
  perform set_config('request.jwt.claim.email', 'dani@truckify-test.invalid', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  set local role authenticated;
  select count(*) into v_zahl from public.truck_kontakt where truck_id = v_truck_a;
  reset role;
  if v_zahl = 0 then
    v_ok := v_ok + 1; raise notice 'OK   Kontakt eines fremden Inhabers ist nicht lesbar';
  else
    v_fehl := v_fehl + 1; raise warning 'FEHLT Kontakt eines fremden Inhabers war lesbar';
  end if;
  -- Gaeste sehen ihn ebenso wenig
  begin
    set local role anon;
    select count(*) into v_zahl from public.truck_kontakt;
    reset role;
  exception when others then
    reset role; v_zahl := 0;
  end;
  if v_zahl = 0 then
    v_ok := v_ok + 1; raise notice 'OK   Gaeste sehen keine Kontakte';
  else
    v_fehl := v_fehl + 1; raise warning 'FEHLT Gaeste sahen Kontakte';
  end if;

  /* 29. Eintragen ohne Gericht oder ohne Telefon scheitert */
  perform set_config('request.jwt.claim.sub', v_anna::text, true);
  perform set_config('request.jwt.claim.email', 'anna@truckify-test.invalid', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  begin
    perform public.truck_anlegen('Leeres Wägeli', '', '', '041 000 00 00', 'Anna Test', 'anna@truckify-test.invalid', '[]'::jsonb);
    v_fehl := v_fehl + 1; raise warning 'FEHLT Eintragen ohne Gericht war moeglich';
  exception when others then
    if sqlerrm like 'ungueltig%' then
      v_ok := v_ok + 1; raise notice 'OK   Eintragen ohne Gericht scheitert';
    else
      v_fehl := v_fehl + 1; raise warning 'FEHLT Falscher Fehler: %', sqlerrm;
    end if;
  end;
  begin
    perform public.truck_anlegen('Leeres Wägeli', '', '', '', 'Anna Test', 'anna@truckify-test.invalid', '[{"name":"Suppe","preis":8}]'::jsonb);
    v_fehl := v_fehl + 1; raise warning 'FEHLT Eintragen ohne Telefon war moeglich';
  exception when others then
    if sqlerrm like 'ungueltig%' then
      v_ok := v_ok + 1; raise notice 'OK   Eintragen ohne Telefon scheitert';
    else
      v_fehl := v_fehl + 1; raise warning 'FEHLT Falscher Fehler: %', sqlerrm;
    end if;
  end;

  raise notice '--- Ergebnis: % bestanden, % fehlgeschlagen ---', v_ok, v_fehl;

  -- Aufraeumen. auth.users haengt mit on delete cascade an allem.
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.email', '', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
    'email', nullif(current_setting('request.jwt.claim.email', true), '')
  )::text, true);
  -- Echtes Supabase sperrt das direkte Loeschen aus storage.objects
  -- (nur ueber die Storage API). Die beiden Testfotos sind reine
  -- Metadaten ohne echte Datei und bleiben darum stehen; wer mag,
  -- entfernt sie im Dashboard unter Storage > truck-fotos.
  begin
    delete from storage.objects where bucket_id = 'truck-fotos'
       and (name like v_truck_a::text || '/%' or name like v_truck_b::text || '/%');
  exception when others then
    raise notice 'HINWEIS Testfotos in storage.objects konnten nicht automatisch geloescht werden: %', sqlerrm;
  end;
  delete from public.push_abos where endpunkt like 'https://push.test.invalid/%';
  delete from public.reports where grund in ('Test', 'Direkt');
  delete from public.spots where id = v_spot;
  delete from public.admins where email = 'chefin@truckify-test.invalid';
  delete from auth.users where email like '%@truckify-test.invalid';

  if v_fehl > 0 then
    raise exception 'Regeltests fehlgeschlagen: % von %', v_fehl, v_ok + v_fehl;
  end if;
end $$;
