# supabase

Schema, Zugriffsregeln und Funktionen von Truckify als SQL.

## Reihenfolge

Im Supabase-Dashboard unter **SQL Editor** nacheinander ausführen:

1. `01_schema.sql` - Tabellen, Typen, Grenzen, Live-Updates
2. `02_rls.sql` - Zugriffsregeln für jede Tabelle
3. `03_funktionen.sql` - Bestellen, Status, Platz buchen, Bewerten
4. `04_storage.sql` - Eimer `truck-fotos` mit einem Ordner pro Truck

Jede Datei lässt sich mehrfach ausführen, ohne Schaden anzurichten.

Danach `90_regeltests.sql` ausführen. Es legt Testdaten mit Fantasienamen
an, prüft 21 Regeln und räumt wieder auf. Am Ende steht die Zeile
`Ergebnis: 21 bestanden, 0 fehlgeschlagen`. Schlägt etwas fehl, bricht
das Skript mit einer Meldung ab.

## Danach

Die eigene E-Mail als Betreiber eintragen:

```sql
insert into public.admins (email) values ('deine@adresse.ch');
```

Unter **Authentication** und **Providers** zwei Dinge einschalten:
- **Anonymous sign-ins**, damit Kunden ohne Konto bestellen können
- **Email** mit Magic Link, für Trucks und den Betreiber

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
