# Plan Truckify

Stand 04.12.2026: Projekt angelegt. Noch kein Code in `app/`. Nächster Schritt: Phase 0.

Regel: Immer nur der nächste offene Schritt. Nach jedem Schritt prüfen, abhaken, hier nachführen.

## Phase 0: Einrichten

- [ ] `git init`, erster Commit mit dem Stand dieses Ordners.
- [ ] Privates GitHub-Repo `truckify` anlegen und verbinden (`gh repo create`, falls Julian bei GitHub angemeldet ist).
- [ ] Playwright einrichten (`tests/`, ein Test, der die Startseite öffnet).

Erfolg: `git status` ist sauber, das Repo ist auf GitHub, `npx playwright test` läuft durch.

## Phase 1: Die App mit echter Karte, noch ohne Datenbank (V10)

Ziel: Die Oberfläche aus V9 läuft als eigene App mit Strassenkarte und GPS. Daten sind Beispiele im Browser.

- [ ] Grundgerüst in `app/`: `index.html`, `style.css`, JavaScript-Module nach dem Aufbau von V9 (`core`, `data`, `map`, `customer`, `truck`, `admin`, `boot`). PWA-Dateien aus V6 übernehmen (Manifest, Icons, Service Worker, `_headers`).
- [ ] Oberfläche und Abläufe aus `vorlage/artefakt-v9` übernehmen: Liste, Truck-Seite, Warenkorb, Verfolgen, Bestellungen, Profil, Truck-Portal, Admin.
- [ ] Kartenmodul neu mit MapLibre und OpenFreeMap: Foto-Marker, Zusammenfassen bei kleinem Massstab, eigener Standort, Auswahl auf der Karte, Mini-Karten im Portal. Zoom bis auf Strassenebene.
- [ ] Echtes GPS mit sauberem Rückfall auf Ortssuche. Die Gemeindeliste aus `ch.json` (Feld `munilabels`) als kleine Datei übernehmen.
- [ ] Datenmodul mit klarer Schnittstelle und einer Demo-Umsetzung im Browser, damit Phase 2 nur dieses Modul austauscht.
- [ ] Tests aus `vorlage/artefakt-v9/tests` sinngemäss übertragen (Kundenablauf Desktop und Handy).

Erfolg: Lokal im Browser bedienbar auf 1440 px und 390 px, hell und dunkel. Karte zeigt Strassen und Hausnummern. Beispiel-Bestellung läuft von Auswahl bis Abholung. Keine Fehler in der Konsole.

## Phase 2: Datenbank und Anmeldung (V11)

Dafür braucht es ein Supabase-Projekt (Region Zürich). Julian legt es an oder meldet sich einmal in der Supabase-CLI an. Schlüssel nie in den Chat.

- [ ] Schema in `supabase/` nach dem Datenmodell in `CLAUDE.md`. Ausgangspunkt: `vorlage/app-v6/supabase/schema.sql`.
- [ ] Zugriffsregeln (RLS) für jede Tabelle. Bestellen, Status ändern und Platz buchen als Datenbank-Funktionen, die Preise und Rechte prüfen.
- [ ] Anmeldung: Kunden anonym, Trucks und Admin per E-Mail-Link.
- [ ] Datenmodul auf Supabase umstellen, Live-Updates für Trucks, Standorte und Bestellstatus.
- [ ] Fotos: Supabase Storage mit Ordner pro Truck.
- [ ] Regeltests: fremden Truck ändern, fremde Bestellung lesen, Preis fälschen, Platz doppelt buchen, mehr als drei offene Bestellungen. Alles muss scheitern.

Erfolg: Zwei Browser, ein Kunde und ein Truck. Die Bestellung erscheint beim Truck live, der Status kommt live zurück. Alle Regeltests bestehen.

## Phase 3: Online stellen (V12)

- [ ] Cloudflare Pages mit dem GitHub-Repo verbinden, Ausgabeordner `app`.
- [ ] Domain `truckify.ch` verbinden (war am 01.12.2026 frei, vorher sichern).
- [ ] Installierbar auf iPhone und Android prüfen.
- [ ] Impressum und Datenschutz mit echten Angaben, danach rechtlich prüfen lassen.
- [ ] Beispiel-Daten ausschaltbar, Admin-E-Mail eintragen.

Erfolg: Die App läuft unter der eigenen Adresse, ein Fremder kann ohne Konto bestellen, ein Truck kann sich selbst eintragen.

## Phase 4: Danach

- [ ] Push-Meldungen bei neuer Bestellung und bei «bereit».
- [ ] Online-Zahlung mit Twint (Payrexx oder Datatrans, braucht Händlervertrag).
- [ ] Schutz vor Missbrauch (Cloudflare Turnstile).
- [ ] Plätze aus Baugesuchen halb automatisch erfassen.

## Was Julian selbst tun muss

- Supabase-Projekt anlegen oder die Anmeldung in der CLI bestätigen (Phase 2).
- Cloudflare Pages mit GitHub verbinden und die Domain kaufen (Phase 3).
- Impressum und Datenschutz liefern und prüfen lassen (Phase 3).

## Entscheide

- 04.12.2026: Eigene App statt Artefakt. Technik: statische PWA, MapLibre mit OpenFreeMap, Supabase, Cloudflare Pages, GitHub.
- 04.12.2026: Die Verschlüsselung der Bestellungen aus V9 fällt weg. Die Zugriffsregeln der Datenbank schützen sie besser.
- 04.12.2026: Der WhatsApp-Weg aus V9 fällt weg, weil in der echten App jeder bestellen kann.
- 04.12.2026: Platzvergabe erzwingt die Datenbank (ein Truck pro Platz und Tag), nicht mehr der Browser.
