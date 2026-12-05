# supabase

Schema, Zugriffsregeln und Funktionen von Truckify als SQL.

## Reihenfolge

Im Supabase-Dashboard unter **SQL Editor** nacheinander ausführen:

1. `01_schema.sql` - Tabellen, Typen, Grenzen, Live-Updates
2. `02_rls.sql` - Zugriffsregeln für jede Tabelle
3. `03_funktionen.sql` - Bestellen, Status, Platz buchen, Bewerten
4. `04_storage.sql` - Eimer `truck-fotos` mit einem Ordner pro Truck
5. `05_push.sql` - Push-Meldungen (Phase 4, optional)
6. `06_turnstile.sql` - Schutz vor Missbrauch (Phase 4, optional)

Jede Datei lässt sich mehrfach ausführen, ohne Schaden anzurichten.

Danach `90_regeltests.sql` ausführen. Es legt Testdaten mit Fantasienamen
an, prüft 26 Regeln und räumt wieder auf. Am Ende steht die Zeile
`Ergebnis: 26 bestanden, 0 fehlgeschlagen`. Schlägt etwas fehl, bricht
das Skript mit einer Meldung ab.

## Danach

Die eigene E-Mail als Betreiber eintragen:

```sql
insert into public.admins (email) values ('deine@adresse.ch');
```

Unter **Authentication** und **Providers** zwei Dinge einschalten:
- **Anonymous sign-ins**, damit Kunden ohne Konto bestellen können
- **Email** mit Magic Link, für Trucks und den Betreiber

## Push-Meldungen einrichten (Phase 4, optional)

Ohne diese Schritte bietet die App keine Meldungen an. Die Bestellung
funktioniert auch ohne.

1. Schlüsselpaar erzeugen, auf dem eigenen Rechner:

```bash
npx web-push generate-vapid-keys
```

Der **öffentliche** Schlüssel kommt in `app/js/konfig.js` unter
`push.vapidOeffentlich`. Der **geheime** bleibt geheim und kommt nur in
Schritt 3 ins Dashboard. Nie in den Chat, nie ins Repo.

2. Funktion veröffentlichen:

```bash
supabase functions deploy push-senden --no-verify-jwt
```

`--no-verify-jwt` ist nötig, weil die Datenbank aufruft, nicht ein
angemeldeter Mensch. Statt des JWT schützt das eigene Geheimnis aus
Schritt 3.

3. Unter **Edge Functions**, **push-senden**, **Secrets** setzen:

| Name | Wert |
| --- | --- |
| `VAPID_OEFFENTLICH` | öffentlicher Schlüssel aus Schritt 1 |
| `VAPID_GEHEIM` | geheimer Schlüssel aus Schritt 1 |
| `VAPID_KONTAKT` | `mailto:` und die eigene Adresse |
| `PUSH_GEHEIMNIS` | eine lange zufällige Zeichenkette, selbst ausgedacht |

4. Die Erweiterung `pg_net` einschalten (**Database**, **Extensions**),
damit die Datenbank die Funktion rufen kann.

5. Im **SQL Editor** die Adresse der Funktion und dasselbe Geheimnis
in den Vault legen:

```sql
select vault.create_secret('https://<projekt>.supabase.co/functions/v1/push-senden', 'push_funktion_url');
select vault.create_secret('<dasselbe PUSH_GEHEIMNIS>', 'push_geheimnis');
```

Fehlt einer dieser Schritte, passiert schlicht nichts: `public.push_senden`
bricht still ab. Eine Meldung ist nie wichtiger als die Bestellung.

Auf dem iPhone kommen Meldungen erst an, wenn die App auf dem
Startbildschirm liegt. Die App sagt das im Profil.

## Schutz vor Missbrauch einrichten (Phase 4, optional)

Ohne diese Schritte läuft alles wie bisher. Die drei offenen
Bestellungen pro Person bremsen dann allein.

1. Bei Cloudflare unter **Turnstile** eine Site für `truckify.ch`
anlegen. Der **Sitekey** ist öffentlich und kommt in
`app/js/konfig.js` unter `turnstile.sitekey`. Der **Secret Key** bleibt
geheim.

2. Funktion veröffentlichen und den geheimen Schlüssel setzen:

```bash
supabase functions deploy turnstile-pruefen
```

Unter **Edge Functions**, **turnstile-pruefen**, **Secrets**:

| Name | Wert |
| --- | --- |
| `TURNSTILE_GEHEIM` | Secret Key aus Schritt 1 |

3. Erst jetzt den Schutz scharf schalten, im **SQL Editor**:

```sql
select vault.create_secret('ja', 'turnstile_an');
```

Ab dann braucht jede neue Bestellung und jeder neue Truck eine gültige
Freigabe. Wieder ausschalten:

```sql
delete from vault.secrets where name = 'turnstile_an';
```

Wichtig: Schritt 3 erst machen, wenn Sitekey und Secret stehen. Sonst
kommt keine Bestellung mehr durch.

## Grundsatz

Dem Browser wird nie getraut. Preise, Total, Abholnummer, Statuswechsel
und die Platzvergabe rechnet und prüft die Datenbank. Der Client hat auf
`orders` kein `insert` und kein `update`.

Fehler tragen vorne eine Kennung, die der Client auswertet:
`nicht-erlaubt`, `nicht-gefunden`, `grenze`, `besetzt`, `ungueltig`.

Massgebend für die Schnittstelle ist `app/js/data.js`.

## Was noch nicht geprüft ist

Die Dateien sind gegen Postgres 16 geprüft, mit nachgebauten Schemas
`auth` und `storage`. Gegen das echte Supabase ist noch nichts gelaufen.
Besonders die Regeln auf `storage.objects` in `04_storage.sql` sind erst
im Dashboard wirklich belegt.

Die Push-Meldungen sind nirgends echt verschickt worden. Geprüft sind
nur die Tabelle, die Regeln und dass eine Bestellung auch dann
durchgeht, wenn die Meldung scheitert.

Beim Schutz vor Missbrauch ist geprüft, dass ein Zugang sich nicht
selbst freigeben und keine fremde Freigabe lesen kann, und dass der
Schutz ausgeschaltet nichts behindert. Dass er eingeschaltet wirklich
sperrt, ist nur gegen einen nachgebauten Vault geprüft, nicht gegen
Cloudflare.
