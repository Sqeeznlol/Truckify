# Truckify

Plattform, die Foodtrucks an gute Standorte bringt (Baustellen aus Baugesuchen, Zwischennutzungen, Events) und Kunden zeigt, welcher Truck in der Nähe steht. Die Kunden-App funktioniert wie Uber Eats zum Abholen: Karte, Tagesmenü, Preise, Route, Vorbestellen. Trucks tragen sich selbst ein. Inhaber ist Julian (Zug). Start schweizweit.

## Ziel dieses Repos

Die echte, öffentliche App. Jeder öffnet sie ohne Claude-Konto, installiert sie auf dem Handy und bestellt. Der bisherige Prototyp (Claude-Artefakt, Stand V9) ist die Vorlage für Aussehen und Abläufe. Er hat zwei Grenzen, die hier wegfallen: keine echte Strassenkarte und kein Bestellen für Fremde.

Wenn Julian nur «weiter» schreibt oder nichts Bestimmtes verlangt: `PLAN.md` öffnen und den nächsten offenen Schritt umsetzen.

## So arbeitest du mit Julian

- Deutsch, Schweizer Schreibweise (ss statt ß), keine Gedankenstriche.
- Antworten extrem kurz. Keine Zusammenfassung am Ende, keine Auswahllisten, keine Rückfragen bei Kleinigkeiten. Entscheide selbst und nenne die Annahme in einem Satz.
- Erst denken, dann klein umsetzen, dann prüfen. Nur anfassen, was zur Aufgabe gehört.
- Nie «fertig» melden, ohne es selbst angeschaut zu haben: Screenshot Desktop (1440 px) und Handy (390 px), hell und dunkel.
- Ungetestetes und Annahmen klar benennen.
- Keine ZIP-Dateien als Lieferung. Nie Lovable vorschlagen.
- Tests nur mit Fantasiedaten, nie mit echten Personen.
- Keine Passwörter oder Schlüssel im Chat oder im Repo. Geheimes nur in `.env` (steht in `.gitignore`). Der Supabase-Schlüssel «service_role» kommt nie in den Browser-Code.
- Keine Massen-Mails oder SMS ohne Einwilligung.
- Beträge als CHF 1'250.00, Datum als TT.MM.JJJJ, Uhrzeit mit 24 Stunden.
- Versionen heissen V10, V11 und so weiter. V9 war der letzte Stand im Artefakt.
- Nach jeder Arbeitsrunde Stand, Entscheide und offene Aufgaben ins Wissenszentrum schreiben (Werkzeug `notiz_speichern`, Projekt «Foodtruck-Plattform»), falls der Connector verbunden ist. Keinen Text zum Kopieren ausgeben.
- `PLAN.md` aktuell halten: erledigte Schritte abhaken, neue Erkenntnisse eintragen.

## Design (fest)

Niveau Apple und Uber Eats. Der Kunde soll die App bedienen können, als würde er sie schon kennen.

- Schwarz und Weiss, ein Blau für Aktionen, Grün nur für «offen». Kein Orange als Hauptfarbe.
- Eine Schrift (Inter), wenige Grössen, grosse Titel eng gesetzt. Viel Weissraum.
- Hell und dunkel. Text immer scharf, kein Weichzeichner hinter Text.
- Keine Icons oder Logos als Dekoration. Keine Buchstaben-Kästchen als Ersatz für fehlende Bilder.
- Keine Zahlen-Abzeichen, die keine echte Meldung sind. Keine Spiel-Elemente.
- Tippflächen mindestens 44 px. Klare leere Zustände und Fehlermeldungen.
- Auf dem Handy: Karte mit Blatt von unten (drei Stufen), Leiste unten mit drei Punkten.
- Massgebend ist `vorlage/artefakt-v9/style.css`. Erst davon abweichen, wenn es einen Grund gibt.

## Technik (entschieden)

- Statische Web-App (PWA) ohne Build-Schritt: HTML, CSS, JavaScript-Module. Kein Framework.
- Karte: MapLibre GL JS mit OpenFreeMap. Echte Strassenkarte, gratis, kein Schlüssel. Stil hell und dunkel an das Design anpassen. Kommen die Kacheln nicht (kein Netz, oder fremde Adressen gesperrt wie in der Artefakt-Vorschau), übernimmt nach sieben Sekunden die Ersatzkarte in `app/js/karte-ersatz.js`. Sie ist eine echte Landkarte aus `app/data/karte-ch.json`: Landesfläche, Nachbarländer, Kantonsgrenzen, 13 Seen, Flüsse und 1624 Orte mit Einwohnerzahl, dazu Zoom und Schieben. Je näher, desto mehr Ortsnamen. Quellen Natural Earth und GeoNames, neu erzeugt mit `werkzeug/karte-neu.sh`. Die Nennung beider Quellen steht auf der Karte und bleibt dort.
- Standort: echtes GPS des Geräts. Ohne Erlaubnis: Ortssuche und Tipp auf die Karte wie im Prototyp.
- Daten, Anmeldung, Live-Updates und Fotos: Supabase, Region Zürich.
- Ansehen geht ohne Konto: Karte, Trucks, Menü, Preise. Bestellen nur mit Konto, Anmeldung mit Google (Supabase OAuth, Provider Google). Trucks und Admin melden sich ebenfalls mit Google an, der E-Mail-Link bleibt als zweiter Weg. Admin ist, wer in der Tabelle `admins` steht. Anonyme Anmeldung wird nicht verwendet, die Datenbank weist sie mit `public.hat_konto()` ab.
- Hosting: Cloudflare Pages aus einem privaten GitHub-Repo. Ausgabeordner ist `app`.
- Tests: Playwright.
- Später, nicht jetzt: Push-Meldungen, Online-Zahlung (Twint über Payrexx oder Datatrans), Schutz vor Missbrauch (Cloudflare Turnstile).

## Ordner

```
app/                  die App, wird veröffentlicht
supabase/             Schema, Zugriffsregeln (RLS) und Funktionen als SQL
werkzeug/             Skripte, die Daten erzeugen (Karte), laufen nur von Hand
tests/                Playwright-Tests
vorlage/artefakt-v9/  Vorlage für Aussehen und Abläufe (neuester Stand)
vorlage/app-v6/       Vorlage für Technik: PWA, MapLibre, Supabase (älteres Design)
PLAN.md               Phasen und nächster Schritt
```

`vorlage/` wird nie veröffentlicht und nicht verändert. Details zu den Vorlagen stehen in `vorlage/LIESMICH.md`.

## Datenmodell (Zielbild)

- `trucks`: Inhaber, Name, Küche, Beschreibung, Telefon, Foto, Angebot, Zahlungsarten, Vorbestellung an oder aus, geprüft, ausgeblendet.
- `menu_items` und `daily_menu`: Gerichte mit Preis, verfügbar oder nicht, Tagesmenü pro Datum.
- `spots`: Plätze des Betreibers mit Adresse, Art, Personen vor Ort, Strom.
- `plan`: Standort eines Trucks pro Tag (Platz oder eigener Ort, Adresse, von, bis, ausverkauft). Pro Platz und Tag höchstens ein Truck, erzwungen von der Datenbank.
- `orders`: Bestellung mit Positionen, Abholzeit, Vorname, Anmerkung, Abholnummer, Status (neu, angenommen, bereit, abgeholt, abgelehnt, storniert).
- `reviews`: eine Bewertung pro Person und Truck, nur nach abgeholter Bestellung.
- `reports`: Meldungen von Kunden, nur für Admin sichtbar.
- `admins`: E-Mails der Betreiber.

## Sicherheit (gilt immer)

- Auf jeder Tabelle Zugriffsregeln (RLS). Ohne Regel ist alles gesperrt.
- Kunden sehen nur eigene Bestellungen. Ein Truck sieht nur Bestellungen an sich. Niemand ändert fremde Trucks.
- Dem Browser nie trauen: Preise, Total, Abholnummer und Statuswechsel rechnet und prüft die Datenbank (Funktionen), nicht der Client.
- Grenzen in der Datenbank: höchstens drei offene Bestellungen pro Person, Längen und Wertebereiche für alle Felder.
- Jeder fremde Text wird vor der Anzeige maskiert (`esc`). Bilder nur aus dem eigenen Speicher.
- Fotos im Browser neu berechnen (entfernt Aufnahmeort), Grösse begrenzen, Ordner pro Truck.
- Vor jeder Veröffentlichung die Regeln mit Tests prüfen: fremden Truck ändern, fremde Bestellung lesen, Preis fälschen, Platz doppelt buchen.

## Befehle

- App lokal starten: `python3 -m http.server 5173 --directory app`, dann `http://localhost:5173`
- Vorlage ansehen: `python3 -m http.server 5180 --directory vorlage/artefakt-v9`, dann `http://localhost:5180/vorschau.html`
- Tests: `npx playwright test`

## Fertig heisst

Ein Schritt ist fertig, wenn sein Erfolgskriterium aus `PLAN.md` geprüft ist, die Tests laufen, die Screenshots angeschaut sind und `PLAN.md` nachgeführt ist.
