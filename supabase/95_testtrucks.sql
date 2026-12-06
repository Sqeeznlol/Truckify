-- Testtrucks fuer das echte Supabase-Projekt.
--
-- Legt sechs erfundene Trucks mit Gerichten, Tagesmenue und Standort fuer
-- heute und die naechsten 13 Tage an (10:30 bis 20:30). So laesst sich die
-- App mit echter Datenbank durchspielen, bevor echte Trucks da sind.
--
-- Alles ist Fantasie: Namen, Telefonnummern, Inhaber. Jeder Truck sagt in
-- der Beschreibung, dass er ein Testeintrag ist. Die Inhaber sind
-- Zugaenge mit der Endung @testtrucks.invalid, mit denen sich niemand
-- anmelden kann.
--
-- Im SQL Editor ausfuehren. Mehrfach ausfuehren schadet nicht: die alten
-- Testtrucks werden zuerst entfernt, die Standorte beginnen wieder ab heute.
-- Entfernen: supabase/96_testtrucks_weg.sql.

do $$
declare
  heute date := (now() at time zone 'Europe/Zurich')::date;
  t record;
  g record;
  v_user uuid;
  v_truck uuid;
  v_item uuid;
  i int;
begin
  -- Alte Testtrucks weg. auth.users haengt mit on delete cascade an
  -- Trucks, Gerichten, Tagesmenue und Standorten.
  delete from auth.users where email like '%@testtrucks.invalid';

  for t in
    select * from (values
      (1, 'Bergchuchi',     'Schweizer Küche', '041 000 10 01', array['bar','twint'],          'Bahnhofplatz, 6300 Zug',                 47.1736, 8.5150),
      (2, 'Nonna Rosa',     'Pizza',           '041 000 10 02', array['bar','twint','karte'],  'Seestrasse 1, 6330 Cham',                47.1820, 8.4630),
      (3, 'Seoul Street',   'Koreanisch',      '041 000 10 03', array['twint','karte'],        'Bahnhofstrasse 20, 6340 Baar',           47.1960, 8.5290),
      (4, 'Taco Loco',      'Mexikanisch',     '041 000 10 04', array['bar','twint'],          'Europaplatz 1, 6005 Luzern',             47.0500, 8.3100),
      (5, 'Grüne Schüssel', 'Vegetarisch',     '044 000 10 05', array['twint','karte'],        'Sihlquai 1, 8005 Zürich',                47.3790, 8.5400),
      (6, 'Röstkiste',      'Kaffee',          '041 000 10 06', array['bar','twint','karte'],  'Industriestrasse 1, 6343 Rotkreuz',      47.1420, 8.4318)
    ) as x(nr, name, kueche, telefon, zahlung, adresse, lat, lon)
  loop
    insert into auth.users (id, email)
      values (gen_random_uuid(), 'truck' || t.nr || '@testtrucks.invalid')
      returning id into v_user;

    insert into public.trucks (inhaber, name, kueche, beschreibung, telefon, zahlung, vorbestellung, geprueft)
      values (v_user, t.name, t.kueche,
              'Testeintrag, kein echter Truck. Zum Ausprobieren von Truckify.',
              t.telefon, t.zahlung, true, true)
      returning id into v_truck;

    -- Gerichte je Truck
    for g in
      select * from (values
        (1, 'Älplermagronen', 'mit Apfelmus',               16.50),
        (1, 'Raclette im Brot', 'Walliser Raclettekäse',     12.00),
        (1, 'Bratwurst',      'mit Bürli und Senf',          9.50),
        (2, 'Margherita',     'Tomate, Mozzarella, Basilikum', 15.00),
        (2, 'Diavola',        'scharfe Salami',              18.00),
        (2, 'Tiramisù',       'hausgemacht',                 7.50),
        (3, 'Bibimbap',       'Reis, Gemüse, Ei, Gochujang', 17.50),
        (3, 'Korean Fried Chicken', 'süss-scharf',           16.00),
        (3, 'Kimchi',         'kleine Portion',              5.00),
        (4, 'Tacos al Pastor','drei Stück',                  14.00),
        (4, 'Burrito',        'Bohnen, Reis, Käse',          15.50),
        (4, 'Nachos',         'mit Guacamole',               9.00),
        (5, 'Buddha Bowl',    'Quinoa, Hummus, Ofengemüse',  17.00),
        (5, 'Falafel Wrap',   'mit Tahini',                  13.50),
        (5, 'Linsensuppe',    'mit Brot',                    9.00),
        (6, 'Cappuccino',     'Hafermilch möglich',          4.80),
        (6, 'Espresso',       null,                          3.50),
        (6, 'Gipfeli',        'Butter',                      2.50)
      ) as y(nr, name, beschreibung, preis)
      where y.nr = t.nr
    loop
      insert into public.menu_items (truck_id, name, beschreibung, preis, verfuegbar)
        values (v_truck, g.name, coalesce(g.beschreibung, ''), g.preis, true)
        returning id into v_item;
      for i in 0..13 loop
        insert into public.daily_menu (truck_id, tag, menu_item_id) values (v_truck, heute + i, v_item);
      end loop;
    end loop;

    -- Standort fuer heute und die naechsten 13 Tage, eigener Ort statt
    -- Platz des Betreibers, damit kein echter Platz belegt wird.
    for i in 0..13 loop
      insert into public.plan (truck_id, tag, adresse, lat, lon, von, bis)
        values (v_truck, heute + i, t.adresse, t.lat, t.lon, '10:30', '20:30');
    end loop;
  end loop;

  raise notice 'Testtrucks angelegt: 6, Standorte vom % bis %', heute, heute + 13;
end $$;
