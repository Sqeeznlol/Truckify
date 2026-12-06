# Plan Truckify

Stand 06.12.2026: Phase 0, 1 und 2 im Code erledigt, Phase 4 bis auf die Online-Zahlung ebenfalls. Das echte Supabase-Projekt (udnhdfkppdoqipdiapui) läuft: SQL eingespielt, Regeltests bestehen 26 von 26 gegen die echte Datenbank, anonyme Anmeldung aus, Site URL und Redirect URLs gesetzt, Project URL und Publishable Key in `app/js/konfig.js` eingetragen. Die App läuft jetzt gegen die echte Datenbank statt gegen Demo-Daten (`beispielDaten` noch `true`). Offen und nur von Julian zu machen: Google-Provider einschalten (Client-ID/Secret), eigene E-Mail in `admins` eintragen, Cloudflare Pages verbinden, Domain kaufen, Impressum/Twint/rechtliche Prüfung (siehe unten).

Regel: Immer nur der nächste offene Schritt. Nach jedem Schritt prüfen, abhaken, hier nachführen.

## Phase 0: Einrichten

- [x] `git init`, erster Commit mit dem Stand dieses Ordners.
- [x] Privates GitHub-Repo `truckify` anlegen und verbinden. Es besteht als `Sqeeznlol/Truckify` und ist als `origin` eingetragen.
- [x] Playwright einrichten (`tests/`, zwei Geräte: Desktop 1440x900 und Handy 390x844).

Erfolg: `git status` ist sauber, das Repo ist auf GitHub, `npx playwright test` läuft durch.

## Phase 1: Die App mit echter Karte, noch ohne Datenbank (V10)

Ziel: Die Oberfläche aus V9 läuft als eigene App mit Strassenkarte und GPS. Daten sind Beispiele im Browser.

- [x] Grundgerüst in `app/`: `index.html`, `style.css`, JavaScript-Module nach dem Aufbau von V9 (`core`, `data`, `map`, `customer`, `truck`, `admin`, `boot`). PWA-Dateien aus V6 übernehmen (Manifest, Icons, Service Worker, `_headers`).
- [x] Oberfläche und Abläufe übernehmen: Liste, Truck-Seite, Warenkorb, Verfolgen, Bestellungen, Profil, Truck-Portal, Admin.
- [x] Kartenmodul neu mit MapLibre und OpenFreeMap: Foto-Marker, Zusammenfassen bei kleinem Massstab, eigener Standort, Auswahl auf der Karte, Mini-Karten im Portal. Zoom bis auf Strassenebene.
- [x] Echtes GPS mit sauberem Rückfall auf Ortssuche. Ortsliste als `app/data/orte.json` (4556 Orte, 182 KB).
- [x] Datenmodul mit klarer Schnittstelle und einer Demo-Umsetzung im Browser, damit Phase 2 nur dieses Modul austauscht.
- [x] Tests: `tests/kunde.spec.js`, `tests/portal.spec.js`, `tests/regeln.spec.js`, je auf Desktop und Handy.

Erfolg: Lokal im Browser bedienbar auf 1440 px und 390 px, hell und dunkel. Karte zeigt Strassen und Hausnummern. Beispiel-Bestellung läuft von Auswahl bis Abholung. Keine Fehler in der Konsole.

Geprüft am 04.12.2026: Screenshots Desktop 1440 px und Handy 390 px, je hell und dunkel, angeschaut. Konsole ohne Fehler. Bestellung von Auswahl bis Abholung durchgespielt.

## Phase 2: Datenbank und Anmeldung (V11)

Dafür braucht es ein Supabase-Projekt (Region Zürich). Julian legt es an oder meldet sich einmal in der Supabase-CLI an. Schlüssel nie in den Chat.

- [x] Schema in `supabase/01_schema.sql` nach dem Datenmodell in `CLAUDE.md`. Grenzen und Wertebereiche stehen als Prüfungen in den Tabellen.
- [x] Zugriffsregeln in `supabase/02_rls.sql` für jede Tabelle. Bestellen, Status, Platz buchen, Bewerten und Melden als Funktionen in `supabase/03_funktionen.sql`. Auf `orders` hat der Client weder `insert` noch `update`.
- [x] Anmeldung im Client: Google zuerst, E-Mail-Link als zweiter Weg (`app/js/anmeldung.js`). Anonyme Anmeldung im Dashboard ausgeschaltet. Google-Provider selbst (Client-ID/Secret) fehlt noch, das macht Julian.
- [x] Datenmodul umgestellt: `app/js/data.js` ist nur noch eine Fassade und lädt `data-demo.js` oder `data-supabase.js`, je nach `konfig.js`. Live-Updates für Trucks, Standorte und Bestellstatus über den Kanal `truckify`. `konfig.js` zeigt jetzt auf das echte Projekt, im Browser noch nicht durchgespielt.
- [x] Fotos: `supabase/04_storage.sql` legt den Eimer `truck-fotos` an, ein Ordner je Truck. Das Hochladen steht im Profil des Portals. `app/js/foto.js` rechnet das Bild vorher im Browser neu: hoechstens 1200 px lange Kante, JPEG, hoechstens 2 MB, Aufnahmeort faellt weg.
- [x] Regeltests in `supabase/90_regeltests.sql`: 21 Prüfungen, darunter fremden Truck ändern, fremde Bestellung lesen, Preis fälschen, Platz doppelt buchen, mehr als drei offene Bestellungen. Alle bestanden.

Geprüft am 05.12.2026: Foto wählen, verkleinern, hochladen und entfernen läuft im Portal, geprüft durch `tests/portal.spec.js` und auf Screenshots in 1440 px und 390 px, hell und dunkel.

Geprüft am 05.12.2026: Beide Datenschichten haben dieselben Methoden, und jeder `rpc`-Aufruf, jede Tabelle und jede Spalte im Client trifft das SQL (`tests/schnittstelle.spec.js`, `tests/sql-passt.spec.js`). 86 Tests laufen durch. Screenshots der Anmeldung auf 1440 px und 390 px, hell und dunkel, angeschaut.

Geprüft am 05.12.2026: Die vier SQL-Dateien laufen auf einer frischen Postgres-16-Datenbank durch, auch zweimal hintereinander. Die Regeltests bestehen 21 von 21. Nachgebaut waren dabei nur die Supabase-Schemas `auth` und `storage`, gegen das echte Supabase ist noch nichts geprüft.

Geprüft am 06.12.2026: `00_alles.sql` und `90_regeltests.sql` gegen das echte Supabase-Projekt (udnhdfkppdoqipdiapui) ausgeführt, keine Fehler, 26 von 26 Regeln bestanden. Drei Stellen in `90_regeltests.sql` mussten dafür angepasst werden (echtes `auth.users.id` ohne Default, `auth.jwt()` braucht den gebündelten `request.jwt.claims`, `storage.objects` lässt sich nicht direkt löschen).

Erfolg: Zwei Browser, ein Kunde und ein Truck. Die Bestellung erscheint beim Truck live, der Status kommt live zurück. Alle Regeltests bestehen.

## Phase 3: Online stellen (V12)

- [ ] Cloudflare Pages mit dem GitHub-Repo verbinden, Ausgabeordner `app`. Vorbereitet: `app/_headers`, `app/_redirects` und die Anleitung in `EINRICHTEN.md`. Julian macht den Rest.
- [ ] Domain `truckify.ch` verbinden (war am 01.12.2026 frei, vorher sichern). Julian.
- [x] Installierbar prüfen: Manifest, Symbole, Service Worker und Start ohne Netz sind durch `tests/pwa.spec.js` geprüft. Auf echtem iPhone und Android noch nicht ausprobiert.
- [x] Impressum und Datenschutz als Seiten, gefüllt aus `app/js/konfig.js`. Die echten Angaben und die rechtliche Prüfung fehlen noch, das macht Julian.
- [x] Beispiel-Daten ausschaltbar über `konfig.beispielDaten`, zusätzlich entfernbar in der Verwaltung. Betreiber-Zugang über `konfig.adminEmails`, ab Phase 2 über die Tabelle `admins`.
- [x] Die Verwaltung zeigt unter Einstellungen eine Liste, was bis zum Start noch offen ist.

Erfolg: Die App läuft unter der eigenen Adresse, ein Fremder kann ohne Konto bestellen, ein Truck kann sich selbst eintragen.

## Phase 4: Danach (V12)

- [x] Push-Meldungen bei neuer Bestellung und bei «bereit». `supabase/05_push.sql`, Edge-Funktion `push-senden`, im Browser `app/js/push.js`. Schalter im Profil und im Portal. Ohne Schlüssel im Vault passiert nichts, die Bestellung geht trotzdem durch.
- [ ] Online-Zahlung mit Twint. Nicht gebaut, braucht einen Händlervertrag. Entscheidungsgrundlage und der Bauplan stehen in `ZAHLUNG.md`. Julian.
- [x] Schutz vor Missbrauch (Cloudflare Turnstile). `supabase/06_turnstile.sql`, Edge-Funktion `turnstile-pruefen`, im Browser `app/js/schutz.js`. Scharf erst, wenn im Vault `turnstile_an` auf `ja` steht.
- [x] Plätze aus Baugesuchen halb automatisch erfassen. In der Verwaltung «Liste einlesen»: Zeilen einfügen, die App liest Adresse, Art, Personen und Strom und setzt den Punkt in die Ortsmitte. Genau macht ihn der Mensch danach auf der Karte.

Geprüft am 05.12.2026: 92 Tests laufen durch, die Regeltests der Datenbank bestehen 26 von 26 auf Postgres 16. Screenshots von Meldungen und Liste einlesen auf 1440 px und 390 px, hell und dunkel, angeschaut. Echt verschickt oder echt geprüft wurde nichts: weder eine Push-Meldung noch ein Turnstile-Nachweis.

## Phase 5: Finden und weitersagen (V13)

- [x] Suchfeld und Filter auf Entdecken: Text sucht in Name, Küche und Tagesmenü, dazu «Jetzt offen» und ein Filter pro Küche. Erscheint erst ab sechs Trucks. Die Karte zeigt immer genau das, was in der Liste steht.
- [x] Merken: Ein Truck lässt sich merken, gemerkte stehen in einem eigenen Abschnitt zuoberst. Liegt im Gerät, nicht in der Datenbank.
- [x] Teilen: Auf der Truck-Seite «Teilen», im Portal «Dein Link» mit Teilen und Kopieren. Damit kann ein Truck seine Seite selbst verbreiten.
- [x] Als App installieren: Knopf im Profil, wo der Browser das anbietet, sonst der Hinweis für iPhone.
- [x] QR-Code zum Ausdrucken (V28). Eigener Encoder in `app/js/qr.js` (Byte-Modus, Korrektur M, Version 1 bis 10). Gegengelesen mit OpenCV: 7 Prüftexte bis 200 Zeichen mit Umlauten, dazu der Code im Portal und auf dem gedruckten Aushang. Im Portal unter Profil, Knopf «Aushang drucken» gibt ein A4-Blatt mit Name, QR-Code und Link. Noch nicht mit einer echten Handykamera gescannt.

Erfolg: Ein Gast findet in einer langen Liste in wenigen Sekunden das Richtige, und ein Truck kann seinen eigenen Link weitergeben.

Aus dem Test mit der Chrome-Erweiterung am 05.12.2026 behoben: Auf dem Desktop fehlte auf «Bestellungen» und «Profil» die Leiste unten, von dort kam man nicht mehr weg. Der Pfeil zurück sprang im Portal und in der Verwaltung nur zwischen den Reitern und blieb dann stehen; Reiter legen jetzt keinen Schritt im Verlauf mehr an. «Route anzeigen» übergab die Koordinaten, der Kartendienst zeigte dann seine eigene Umschreibung des Punktes und damit eine ganz andere Adresse; jetzt geht die Adresse mit. Die Knöpfe für die Menge waren 36 px statt 44 px.

Geprüft am 05.12.2026: 104 Tests laufen durch. Suche, Filter, Merken und der Link im Portal haben eigene Tests. Screenshots auf 1440 px und 390 px, hell und dunkel, angeschaut. Nicht geprüft: Teilen über das Gerät und der Installieren-Knopf, beides gibt es im Testbrowser nicht.

## Was Julian selbst tun muss

- Supabase-Projekt anlegen oder die Anmeldung in der CLI bestätigen (Phase 2).
- Push-Meldungen einrichten: VAPID-Schlüssel erzeugen, Funktion veröffentlichen, Secrets und Vault setzen (Phase 4, Schritte in `supabase/LIESMICH.md`).
- Turnstile einrichten: Site bei Cloudflare anlegen, Secret setzen, dann scharf schalten (Phase 4).
- Entscheiden, ob und wie online bezahlt wird (`ZAHLUNG.md`).
- Cloudflare Pages mit GitHub verbinden und die Domain kaufen (Phase 3).
- Impressum und Datenschutz liefern und prüfen lassen (Phase 3).

## Erkenntnisse

- 04.12.2026: Der Ordner `vorlage/` ist nicht im Repo. Aussehen und Abläufe sind aus dem Design-Abschnitt in `CLAUDE.md` und den Notizen zu V7, V8 und V9 im Wissenszentrum neu aufgebaut. `vorlage/artefakt-v9/style.css` liegt nicht vor, deshalb ist `app/style.css` die neue Massgabe.
- 04.12.2026: MapLibre 5.6.1, Inter und die Kartenstile liegen in `app/lib/` und `app/schrift/`. Die App ruft im Betrieb nur `tiles.openfreemap.org` auf, sonst nichts von aussen. `app/_headers` erlaubt per CSP genau das.
- 04.12.2026: Das Zusammenfassen der Marker rechnet die App selbst auf einem Pixelraster, kein Supercluster. Marker brauchen `position` von MapLibre, eigenes `position` bricht die Lage.
- 04.12.2026: `[hidden] { display: none !important; }` ist nötig, sonst überschreibt eine Ansichtsregel das Attribut und legt eine weisse Fläche über alles.
- 04.12.2026: Playwright nutzt den vorinstallierten Chromium über `executablePath`, weil die mitgelieferte Version nicht passt.
- 05.12.2026: Alle Einstellungen der Veröffentlichung stehen in `app/js/konfig.js`. Die Datei liegt im Browser und ist öffentlich lesbar, deshalb kommt dort nie ein geheimer Schlüssel hinein.
- 05.12.2026: `reports` hängt bewusst an keinem Fremdschlüssel und trägt den Truck-Namen als Kopie. Eine Meldung ist ein Beleg und soll den gemeldeten Truck überleben. Zwei Fremdschlüssel mit «set null» auf derselben Zeile gerieten sich beim Löschen eines Zugangs ausserdem in die Quere.
- 05.12.2026: Die Hilfsfunktionen `ist_admin` und `ist_mein_truck` brauchen das Ausführungsrecht auch für `anon`, weil Regeln sie aufrufen, die für Gäste gelten. Ohne das sieht ein Gast keinen einzigen Truck.
- 05.12.2026: Bestellpositionen stehen als `jsonb` in `orders`, nicht in einer eigenen Tabelle. Sie ändern sich nach dem Anlegen nie und werden ausschliesslich von `public.bestellen()` geschrieben.
- 05.12.2026: Ein offenes Fenster blieb beim Wechsel der Ansicht stehen, etwa mit der Zurücktaste des Handys. Jetzt schliesst jedes Fenster bei `hashchange`. Sonst lag eine graue Fläche über der neuen Ansicht, und nichts liess sich mehr antippen.
- 05.12.2026: `supabase/00_alles.sql` fasst alle SQL-Dateien zusammen, damit nur einmal eingefügt werden muss. Erzeugt mit `bash supabase/erzeugen.sh`, ein Test prüft, dass sie zu den einzelnen Dateien passt.
- 05.12.2026: Push und Turnstile hängen beide an einem Eintrag im Vault. Fehlt er, läuft alles wie vorher. Das ist Absicht: eine halb eingerichtete Meldung darf nie eine Bestellung verhindern, und ein halb eingerichteter Schutz darf nie alle aussperren.
- 05.12.2026: Der Ausloeser für Push nennt die Spalte `nummer`, nicht `abholnummer`. Der falsche Name fiel erst in den Regeltests auf, nicht beim Einspielen: plpgsql prüft Feldnamen erst beim Ausführen.
- 05.12.2026: Freigaben für Turnstile schreibt allein die Edge-Funktion mit dem Dienstschlüssel. Der Browser hat auf `turnstile_frei` kein `insert`, sonst könnte er sich selbst freigeben.
- 05.12.2026: Das Foto wird vor dem Hochladen auf eine Leinwand neu gezeichnet. Das entfernt alle Zusatzangaben der Kamera, auch den Aufnahmeort, ohne eine zusätzliche Bibliothek. Hochgeladen wird nie die Datei des Geräts.
- 05.12.2026: Eine Karte ohne geladenen Stil blieb eine leere Fläche. Jetzt erscheint nach sieben Sekunden ein Hinweis. Das greift ohne Netz und überall dort, wo fremde Adressen gesperrt sind, etwa in der Artefakt-Vorschau.
- 05.12.2026: `data.js` lädt die Datenschicht mit `await` auf oberster Ebene. Dadurch läuft `boot.js` erst nach dem `load`-Ereignis, ein `addEventListener('load', ...)` feuert nie mehr. Der Service Worker meldet sich jetzt sofort an, wenn das Laden schon fertig ist.
- 05.12.2026: Beide Datenschichten stehen in der Schale des Service Workers, sonst startet die App ohne Netz nicht.
- 05.12.2026: Netzfehler melden die Browser auf Englisch («Failed to fetch»). Die Datenschicht fängt das ab und zeigt einen deutschen Satz. Startet die Datenbank gar nicht, zeigt die App eine Seite mit «Nochmal versuchen» statt einer weissen Fläche.
- 05.12.2026: Der Titel stand doppelt, in der Kopfzeile und gleich darunter als Überschrift. Jetzt entscheidet die Breite: Auf dem Handy traegt die Kopfzeile den Titel und ist die Überschrift, auf dem Desktop bleibt die Überschrift im Inhalt und die Kopfzeile zeigt nur den Pfeil.
- 05.12.2026: Das Blatt auf dem Handy scrollt in der mittleren Stufe nicht. Wer das Suchfeld antippt, schiebt es darum automatisch ganz hoch, sonst bleibt der untere Teil der Liste unerreichbar.
- 05.12.2026: `main` ist angelegt und zeigt auf denselben Stand wie der Arbeits-Branch. Cloudflare Pages veröffentlicht `main`. Gearbeitet wird weiter auf `claude/fervent-pasteur-tfdoyw`.

## Entscheide

- 04.12.2026: Eigene App statt Artefakt. Technik: statische PWA, MapLibre mit OpenFreeMap, Supabase, Cloudflare Pages, GitHub.
- 04.12.2026: Die Verschlüsselung der Bestellungen aus V9 fällt weg. Die Zugriffsregeln der Datenbank schützen sie besser.
- 04.12.2026: Der WhatsApp-Weg aus V9 fällt weg, weil in der echten App jeder bestellen kann.
- 04.12.2026: Platzvergabe erzwingt die Datenbank (ein Truck pro Platz und Tag), nicht mehr der Browser.
- 04.12.2026: Kundendaten liegen in Phase 1 im `localStorage` unter `truckify.`. In Phase 2 ersetzt Supabase nur `app/js/data.js`.
- 04.12.2026: `app/js/data.js` rechnet Preis, Total und Abholnummer selbst und ignoriert Beträge vom Aufrufer, damit Phase 2 dieselbe Schnittstelle in Datenbank-Funktionen abbilden kann.

## Erkenntnis: abgeschnittene Kanten (V14)

Die Filterreihe scrollt seitwaerts. Sie endete mitten in der Flaeche, der letzte
Filter war halb da und sah nach einem Fehler aus. Jetzt reicht sie bis an den
Rand und bekommt dort einen weichen Rand, sobald links oder rechts noch etwas
steht (`data-rand` auf `.chips`).

Die Fehlerseite eines unbekannten Trucks zeigte den gleichen Satz zweimal, in
der Kopfzeile und gross in der Mitte. Der Kopf traegt jetzt nur den Pfeil.

Geprueft mit zwei Messskripten ueber alle vierzehn Adressen, 390 px und 1440 px:
kein Element ragt aus dem Fenster, kein Text wird unbeabsichtigt gekappt, und
am Ende jeder Liste steht der letzte Eintrag frei ueber der Leiste. Die einzige
gewollte Ellipse ist die Gerichtzeile in der Truckliste.

## Phase 6: Bestellen nur mit Konto (V15)

Entscheid von Julian am 05.12.2026: Bestellen geht nur mit Konto, und zwar mit
dem Google-Konto. Ansehen bleibt offen, ohne Anmeldung.

- [x] Datenschicht: `angemeldet()`, `konto()` und `anmeldenGoogle()` in beiden
      Umsetzungen. Die anonyme Anmeldung bei Supabase faellt weg.
- [x] Warenkorb zeigt ohne Konto Posten und Total, danach den Anmeldeblock.
      Der Warenkorb bleibt ueber die Anmeldung erhalten.
- [x] Reiter Bestellungen und Profil zeigen ohne Konto den Weg zur Anmeldung.
- [x] Truck-Portal und Verwaltung: Google zuerst, E-Mail-Link darunter.
- [x] Datenbank: `public.hat_konto()` weist anonyme Zugaenge ab, geprueft in
      bestellen, bewerten, melden und truck_anlegen.
- [x] Scrollbalken in den Flaechen der App ausgeblendet. Auf Windows war er
      fest eingeblendet und zog einen grauen Strich durch die Liste.
- [x] Anonyme Anmeldung im Dashboard ausgeschaltet, Site URL (https://truckify.ch)
      und Redirect URLs (https://truckify.ch/**, http://localhost:5173/**) gesetzt.
- [ ] Julian: in Supabase den Provider Google einschalten, Client-ID und
      Secret aus der Google Cloud Console eintragen.

Erfolgskriterium: Ohne Konto kommt man bis zum Warenkorb und sieht das Total,
aber nicht weiter. Nach der Anmeldung geht es ohne Umweg weiter, der Korb ist
noch da. Ein Bestellversuch ohne Konto scheitert auch an der Datenschicht.

## Erkenntnis: wenn die Karte nicht kommt (V16)

Im Artefakt sperrt der Rahmen fremde Adressen, darum laedt OpenFreeMap dort
nie. Auf der eigenen Adresse bei Cloudflare Pages laedt sie. Der Zustand muss
aber trotzdem gut aussehen, denn er tritt auch im Zug ohne Empfang auf.

- Der Hinweis auf der grossen Karte sagt jetzt "Keine Verbindung" nur dann,
  wenn wirklich keine da ist, sonst "Karte nicht geladen", dazu ein Satz, dass
  die Liste trotzdem bereitsteht, und ein Knopf "Nochmals versuchen".
- Auf dem Handy sass der Hinweis mittig und damit halb unter dem Blatt, der
  Knopf war unerreichbar. Er steht jetzt bei 24 Prozent Hoehe.
- Die kleine Karte auf der Truckseite und im Portal verschwindet, statt als
  leere graue Flaeche stehen zu bleiben. Adresse und Route-Knopf genuegen.

## Phase 7: Die Karte geht immer (V17)

Die Strassenkarte braucht Kacheln von tiles.openfreemap.org. Der Artefakt-Rahmen
sperrt fremde Adressen, darum laedt sie dort nie, und ohne Netz auch nicht. Ein
Hinweiskasten statt einer Karte ist zu wenig.

- [x] `app/js/karte-ersatz.js`: Umriss der Schweiz auf 190 Punkte vereinfacht,
      in Mercator gerechnet, als SVG-Pfad in der Datei. Dazu zehn Staedte zur
      Orientierung. Laedt nichts nach, kennt keinen Zoom.
- [x] `Hauptkarte` schaltet nach sieben Sekunden ohne Kartenstil darauf um und
      leitet alle ihre Methoden dorthin. Ein Knopf "Karte laden" versucht es
      neu, falls das Netz spaeter da ist.
- [x] Ohne Zoom liegen nahe Trucks uebereinander: sie werden nach Abstand
      gruppiert, bekommen eine Zahl, und ein Tipp legt sie in einen Ring
      auseinander.
- [x] Panel und Blatt liegen ueber der Karte, die Ersatzkarte laesst ihnen
      Platz, damit die ganze Schweiz sichtbar bleibt.
- [x] Die kleine Karte auf der Truckseite faellt weiterhin weg, statt leer zu
      bleiben. Dort genuegen Adresse und Route-Knopf.

Erfolgskriterium: Mit gesperrten Kacheln zeigt die Startseite die Schweiz mit
den Trucks, auf 390 px und 1440 px, hell und dunkel. Mit Kacheln bleibt die
echte Strassenkarte. Drei Tests in `tests/karte.spec.js` halten das fest.

## Phase 8: Die Ersatzkarte wird eine Landkarte (V18)

Ein Umriss mit zehn Staedten war keine Karte. Wer in Zug steht, sieht nicht,
wo er ist. Die Ersatzkarte hat jetzt denselben Inhalt wie eine gedruckte
Uebersichtskarte, nur ohne Strassen.

- [x] `app/data/karte-ch.json` (123 KB): Landesflaeche, Nachbarlaender,
      Kantonsgrenzen, 13 Seen mit Namen, Fluesse und 1624 Orte mit
      Einwohnerzahl. Alles vorprojiziert und als SVG-Pfad abgelegt, der
      Browser rechnet nichts.
- [x] `werkzeug/karte-neu.sh` erzeugt die Datei neu aus Natural Earth und
      GeoNames. Ohne dieses Skript waere die Datei eine Blackbox.
- [x] Zoom und Schieben: Rad, Pinch, zwei Knoepfe mit 44 px. Je naeher, desto
      mehr Ortsnamen, von 25'000 Einwohnern herunter bis zum Dorf.
- [x] Die Beschriftung weicht in acht Lagen aus und wird weggelassen, wenn
      kein Platz ist. Nichts wird angeschnitten, und unter Panel und Blatt
      steht kein Name.
- [x] Die Quellen stehen unten rechts auf der Karte. GeoNames ist CC BY 4.0,
      die Nennung ist Pflicht.
- [x] Der eigene Standort wird abgelehnt, wenn das Geraet einen Punkt
      ausserhalb der Schweiz meldet. Ohne GPS ortet ein Browser ueber die
      Internet-Adresse, und die zeigt auf ein Rechenzentrum.

Erfolgskriterium: Mit gesperrten Kacheln zeigt die Startseite eine Landkarte
mit Zuerich, Genf, den Seen und den Trucks, auf 390 px und 1440 px, hell und
dunkel. Zoomen bringt feinere Orte. Sieben Tests in `tests/karte.spec.js`.

### Nachgebessert: lesbar statt vollstaendig (V18)

Die erste Fassung schrieb jeden Ort hin, den sie unterbringen konnte. Das
war ein Buchstabenteppich, und die Trucks gingen darin unter.

- [x] Ortsnamen brauchen Luft: Mindestabstand von 72 px in der Uebersicht
      bis 54 px ganz nah. Damit fallen die Agglomerationsgemeinden weg,
      nicht aber die Staedte. Eine Stadt ab 50'000 steht immer, sonst
      waere Winterthur neben Zuerich verschwunden.
- [x] Drei klare Schriftstufen statt vier, kleine Orte gedimmt.
- [x] Trucks mit weissem Rand und Schatten: sie sind der Grund, warum
      jemand auf die Karte schaut.
- [x] Naeher als etwa 50 km Bildbreite laesst sich nicht mehr zoomen. Die
      Karte kennt keine Strassen, ein leeres Bild waere schlechter als
      keines.

### Die echte Strassenkarte, mit Netz geprueft

Die Ersatzkarte ist der Notnagel. Der richtige Fall ist die Strassenkarte von
OpenFreeMap, und die laedt ueberall ausser im Artefakt-Rahmen. Sie wurde in
dieser Runde zum ersten Mal mit Netz angeschaut, und dabei fiel auf:

- [x] Die Karte schrieb "Switzerland" und "Mulhouse". Jetzt stehen Laender auf
      Deutsch und Orte in der Landessprache: Schweiz, aber Sion und Delémont,
      nicht Sitten und Delsberg.
- [x] Der Startausschnitt lag zur Haelfte hinter dem Panel, auf dem Handy war
      die Schweiz fast ganz unter dem Blatt. Jetzt passt die Karte die Schweiz
      in den freien Teil ein, auf beiden Breiten.
- [x] `maxBounds` war so eng wie die Schweiz. MapLibre klemmt dann jede
      Verschiebung fest, und der Startausschnitt liess sich gar nicht setzen.
      Der Rahmen geht jetzt bis Mitteleuropa, `minZoom` auf 5.5, damit die
      ganze Schweiz auch auf 390 px ueber das Blatt passt.

### Bekannte Luecke

Die Ersatzkarte hat keine Strassen und keine Gemeindegrenzen. Natural Earth
ist dafuer zu grob. Wer das will, braucht swisstopo swissTLMRegio, mehrere
hundert MB. Die echte Karte hat Strassen, sie laedt nur im Artefakt nicht.

## Phase 9: Die App vom Kunden her durchgesehen (V19)

Julian sagte, die App sei als Kunde unbrauchbar. Sie wurde darum Bildschirm
fuer Bildschirm angeschaut, mit Netz, auf 1440 px und 390 px, hell und
dunkel, vom Oeffnen bis zur Abholnummer.

Gefunden und behoben:

- [x] **Die Karte zeigte kein Essen.** Beim Start passte sie die ganze
      Schweiz ein. Acht Trucks fielen dabei in eine einzige schwarze Blase
      ueber Zug, der Rest des Bildes war Frankreich. Jetzt legt sich der
      Ausschnitt auf die Trucks, mit Zuschlag fuer die Schildchen, solange
      niemand selbst geschoben hat. Gleiches in der Ersatzkarte, dort
      begrenzt auf Regionsgroesse, weil sie keine Strassen kennt.
- [x] **Marker sagten nichts.** Graue Kreise, einer wie der andere. Jetzt
      traegt jeder Truck sein Schildchen mit Namen und einem gruenen Punkt,
      wenn er offen ist. Der gewaehlte ist schwarz gefuellt. Weil
      Schildchen breit sind, misst das Zusammenfassen jetzt waagrecht
      grosszuegiger als senkrecht.
- [x] **Erfundene Fotos.** Die Beispiel-Trucks hatten bunte Farbverlaeufe
      als Bild, in der Liste, im Kopf der Truck-Seite und auf der Karte.
      Das sieht nach Fehler aus und sagt nichts. Ohne Foto steht jetzt
      nichts: kein Kaestchen, kein Heldenbild. Ein echter Truck laedt sein
      Foto im Portal hoch.
- [x] **Wo steht der Truck?** In der Liste fehlte der Ort. Jetzt:
      "Burger · 1.2 km · Zug".
- [x] **Reihenfolge der Truck-Seite.** Merken und Teilen standen vor dem
      Menu. Jetzt: Name, offen bis, Beschreibung, Tagesmenue, Standort mit
      Karte und Route, Angaben, Bewertungen, zuletzt Merken und Teilen.
- [x] **Standort als Mangel gemeldet.** "Standort nicht gesetzt" als
      erstes auf dem Bildschirm. Die Zeile ist weg, dafuer steht "In der
      Naehe" zuvorderst in der Filterreihe. Auf dem Handy werden damit
      zwei Truck-Zeilen mehr sichtbar.
- [x] **Der Bestellbalken schwebte** mitten im Weissraum, wenn die Seite
      kuerzer war als das Fenster. Jetzt klebt er unten. Leere Zustaende
      stehen in der Mitte der freien Flaeche.
- [x] **Die Meldung deckte den Hauptknopf zu.** Sie steht jetzt darueber.
- [x] "CHF 16.50 je Stück" brach mitten im Wort um. Jetzt "à CHF 16.50".
- [x] **Absturz nach dem Umschalten auf die Ersatzkarte**: aufgeschobene
      Kartenbefehle liefen auf die schon entfernte Karte, `flyTo` von
      `null`. Sie werden jetzt verworfen, wenn die Karte weg ist.
- [x] **Die Quellenangabe fehlte.** CLAUDE.md und die Notiz zu V18 sagten,
      sie stehe auf der Ersatzkarte. Sie stand nie im Code. GeoNames ist
      CC BY 4.0, die Nennung ist Pflicht. Jetzt steht
      "Natural Earth · GeoNames (CC BY 4.0)" auf der Karte, mit Test.

Tests: 124 gruen (vorher 120). Neu: Karte zeigt die Trucks mit Namen und
nichts haengt am Rand heraus, ohne Foto steht kein Platzhalter,
Quellenangabe sichtbar. Zwei alte Kartentests passten nicht mehr zum
neuen Startausschnitt und wurden umgeschrieben.

### Zweiter Durchgang, gleiche Runde

- [x] Tippflaechen der Karten-Marker: Schildchen sind 25 px hoch, die
      Trefferflaeche ist jetzt 45 px, die der Haufen 56 px. Unsichtbar,
      ohne dass die Schildchen groesser werden.
- [x] Auf dem Desktop stand unter "Standort heute" eine zweite Karte,
      obwohl die grosse Karte hinter dem Panel denselben Punkt zeigt. Auf
      dem Handy bleibt sie, dort sieht man die grosse Karte nicht.
- [x] In der breiten Ansicht lief ein Knopf ueber 832 px. Jetzt hoechstens
      420 px.
- [x] Portal und Verwaltung sagten "keine Anmeldung per E-Mail-Link".
      Das stimmt so nicht mehr: ohne Datenbank wird die Anmeldung
      nachgestellt, mit Datenbank laeuft sie ueber Google.
- [x] Ist gerade kein Truck offen, steht jetzt "offen ab 11:00" oder
      "heute niemand mehr offen" statt nur der Anzahl.

### Was als Naechstes auffaellt (noch offen)

- Die App kennt nur heute. Ein Truck ohne Plan fuer heute faellt ganz aus
  der Liste, obwohl er morgen irgendwo steht. Ein Abschnitt "Morgen
  unterwegs" waere der naechste echte Schritt. Vorbestellen bleibt dabei
  auf heute beschraenkt.
- Trucks haben keine Fotos, bis sie selbst eines hochladen. Das ist
  richtig so, macht die Liste aber karg. Das Portal sollte beim ersten
  Einrichten deutlicher nach einem Foto fragen.

### Dunkle Karte (V19)

Julian: ist die Karte so dunkel schoen? Nein, war sie nicht. Der dunkle
Stil von OpenFreeMap ist schwarz in schwarz: Wasser rgb(27,27,29) neben
Land rgb(12,12,12), Ortsnamen in Grau 101, alles in Grossbuchstaben.
Seen waren nicht zu sehen, Strassen kaum.

- [x] Die Farben werden nach dem Laden auf das Design gezogen, mit
      denselben Toenen wie die Ersatzkarte: Land #131316, Wasser #1c3645,
      Fluesse #274457, Strassen von #2a2a30 bis #47474f, Grenzen #45454f
      und #5f5f69, Ortsnamen #e4e4e9 mit dunklem Saum.
- [x] Ortsnamen und Seenamen stehen auch im Dunkeln gemischt statt in
      Grossbuchstaben, wie im hellen Stil.
- [x] Dasselbe beim Umschalten von hell auf dunkel, nicht nur beim Start.

Der helle Stil (positron) bleibt unveraendert, er war schon gut.

### Supabase, bereit zum Anschliessen

`supabase/LIESMICH.md` stand noch auf dem alten Stand und haette zu einer
falschen Einrichtung gefuehrt: es verlangte **Anonymous sign-ins**,
obwohl die Datenbank anonyme Konten mit `public.hat_konto()` abweist.

- [x] Korrigiert: Google einschalten, Anonymous aus, E-Mail-Link als
      zweiter Weg, Site URL und Redirect URLs setzen.
- [x] Der kurze Weg steht jetzt zuoberst: `00_alles.sql` einmal
      ausfuehren, dann `90_regeltests.sql` (26 Regeln).
- [x] Wo Project URL und anon-Schluessel hingehoeren, und dass
      service_role nirgends hin gehoert.

Erledigt am 06.12.2026: SQL ausgefuehrt (26 von 26 Regeln bestanden),
anonyme Anmeldung aus, Site URL/Redirect URLs gesetzt, Project URL und
Publishable Key in `app/js/konfig.js` eingetragen.

Offen, und nur von Julian zu machen: Google-Provider einrichten
(Client-ID/Secret), eigene E-Mail in `admins` eintragen. Danach kann
der Bestellweg zum ersten Mal mit echtem Google-Konto geprueft werden.

## Phase 10: Die Karte (V20)

Die dunkle Karte war schon gezogen, aber die Karte selbst hatte noch
Fehler.

- [x] **Marker standen falsch.** Die 44-px-Tippflaeche hatte den Markern
      `position: relative` gegeben. Damit war MapLibres eigenes
      `position: absolute` ueberschrieben: die Schildchen rutschten der
      Reihe nach nach unten, je spaeter sie gezeichnet wurden, und eines
      hing unter dem Bildrand. Die Regel ist weg, die Tippflaeche bleibt.
      Der Test prueft jetzt auch die Unterkante.
- [x] Zoomknoepfe auf dem Desktop oben rechts. Auf dem Handy nicht: dort
      zoomt man mit zwei Fingern. Uebernimmt die Ersatzkarte, verschwinden
      sie, sie bringt ihre eigene Leiste mit.
- [x] Knopf «Trucks zeigen», sobald kein Truck mehr im freien Teil des
      Bildes steht. Er prueft die wirklichen Schildchen, nicht die
      Koordinaten, und gilt fuer beide Karten.
- [x] Wird die Karte groesser oder kleiner, wird neu auf die Trucks
      gefasst, solange niemand selbst geschoben hat.
- [x] Heller Stil an die gleiche Palette gezogen wie der dunkle: Wasser
      #bfd8ea, Fluesse #abc9de, Seenamen #5a86a3 mit weissem Saum, Land
      #f5f5f2, Wald und Park #e4eae0.
- [x] Geschlossene Trucks stehen blasser auf der Karte, damit Gruen nur
      «offen» heisst.
- [x] Die Nennung von OpenStreetMap lag auf dem Handy hinter dem Blatt.
      Sie steht jetzt oben, und das Polster oben haelt die Schildchen
      davon frei.

Geprueft: 126 Tests gruen, Screenshots Desktop 1440 px und Handy 390 px,
hell und dunkel, mit Kacheln und ohne.

## Phase 11: Benutzbar fuer Fremde (V21)

Die App lief, aber nur mit Beispiel-Trucks und nur fuer heute. Ein
fremder Truck haette nicht gewusst, wo er anfangen soll, und ein Kunde
nicht, was ihn beim Bestellen erwartet.

Fuer den Truck:

- [x] Das Portal fuehrt nicht mehr mit einer Liste fremder Trucks ein,
      sondern mit «Eigenen Truck eintragen». Die Beispiele stehen
      darunter als «Oder einen Beispiel-Truck ansehen».
- [x] **Erste Schritte** ueber den Tabs: Gerichte anlegen, Tagesmenue
      heute, Standort, Telefon. Zaehlt mit, wie viele erledigt sind, und
      verschwindet, sobald alles steht. Jede Zeile springt an die
      richtige Stelle.
- [x] Ein neu angelegtes verfuegbares Gericht kommt sofort ins Angebot
      von heute. Vorher waren es zwei Schritte, die niemand erwartet.
- [x] Zeiten als Auswahl in 15-Minuten-Schritten statt `input type=time`.
      Das Zeitfeld des Browsers zeigte je nach Sprache «02:00 PM».
- [x] Ton und Vibration bei neuer Bestellung, solange das Portal offen
      ist (`app/js/signal.js`). Im Portal abschaltbar. Push kommt
      spaeter, bis dahin ist das der einzige Hinweis.
- [x] Die Verwaltung zeigt neue, noch nicht geprueft Trucks zuoberst.

Fuer den Kunden:

- [x] **Morgen unterwegs** unter der Liste von heute. Wer am Abend
      schaut, sieht nicht mehr eine leere Seite.
- [x] Der naechste Standort steht auf der Truck-Seite («Morgen hier»).
- [x] Abholzeiten mit Abstand statt nur Uhrzeit: «so bald wie moeglich»,
      «in 20 Min.».
- [x] Vorname aus dem Konto vorausgefuellt.
- [x] Zahlungsarten des Trucks stehen im Warenkorb, bevor man bestellt.
- [x] **Bestellbedingungen** als eigene Seite, verlinkt direkt ueber dem
      Bestellknopf und im Profil. Vertrag mit dem Truck, Bezahlen vor
      Ort, Abholen, Stornieren, Ablehnung, Preise inkl. MwSt.
      Rechtlich noch nicht geprueft, der Hinweis steht auf der Seite.

Geprueft: 134 Tests gruen, Screenshots Desktop 1440 px und Handy 390 px,
hell und dunkel, dazu der ganze Weg «fremder Truck traegt sich ein bis
er in der Kundenliste steht».

## Phase 12: Was im Alltag gefehlt haette (V22)

- [x] **Standort fuer mehrere Tage.** Vorher liess sich nur heute und
      morgen eintragen, jeden Tag von vorne. Jetzt: «Für weitere Tage»
      uebernimmt einen Standort auf beliebige der naechsten 14 Tage
      (belegte Plaetze sind gesperrt und angeschrieben), und «Weiteren
      Tag eintragen» oeffnet jeden Tag nach morgen. Eintraege unter
      «Später» lassen sich antippen und aendern.
- [x] **Der Kunde hoert, wenn sein Essen bereit ist.** Ton und Vibration
      bei angenommen, bereit und abgelehnt, solange die Bestellung oder
      die Liste offen ist. Beim Oeffnen bleibt es still.
- [x] **Cursor sprang im Fenster zurueck.** Wer schneller als 40 ms ins
      zweite Feld tippte, schrieb den Preis in den Namen. Gefunden, weil
      ein Test in einem von vier Laeufen scheiterte.

Geprueft: 140 Tests gruen, beide neuen Fenster auf Handy hell und
Desktop dunkel angeschaut.

Weiterhin offen: Push bei geschlossener App, Online-Zahlung, Test auf
einem echten iPhone, Bestellbedingungen rechtlich pruefen.

## Phase 13: Bestellen wie man es kennt (V23)

Der Kundenweg Bild fuer Bild neben Uber Eats gelegt.

- [x] Gerichte: bei null steht nur das Plus. Minus und Zahl kommen mit
      dem ersten Stueck. Vorher stand ueberall «− 0 +».
- [x] Der Balken unten ist ein einziger Knopf «Warenkorb ansehen» mit
      Anzahl links und Betrag rechts, statt Betrag plus «Weiter».
- [x] «Nochmals bestellen» auf abgeschlossenen Bestellungen. Fuellt den
      Korb mit dem, was heute im Angebot ist, und sagt, wenn etwas fehlt.
- [x] Immer nur eine Meldung am unteren Rand. Zwei uebereinander haben
      den Inhalt verdeckt.

Geprueft: 142 Tests gruen, Truck-Seite auf Handy und Desktop, hell und
dunkel angeschaut.

Groesste Luecke zum Vorbild: Bilder. Uber Eats lebt von Fotos, hier
gibt es sie erst, wenn Trucks welche hochladen. Fotos pro Gericht sind
noch nicht gebaut.

## Phase 14: Am echten Supabase-Projekt (V24)

Seit dem 06.12.2026 steht die echte Projektadresse in `app/js/konfig.js`.
Die App laeuft damit gegen die Datenbank, nicht mehr gegen die Demo.

- [x] Tests laufen trotzdem immer gegen die Demo-Daten: `tests/basis.js`
      liefert `konfig.js` im Test mit leerer Supabase-Adresse aus, auch an den
      Service Worker. Kein Test schreibt in die echte Datenbank.
- [x] Echte App angesehen (Handy hell und dunkel, Desktop, Portal, Profil):
      Strassenkarte laedt, keine Fehler in der Konsole, leere Liste sagt
      «Heute steht kein Truck» mit dem Weg zum Eintragen.
- [x] Ist Google im Projekt noch aus, zeigt der Knopf eine klare Meldung statt
      der rohen Fehlerseite von Supabase.
- [ ] Julian: Google-Provider einschalten (Client-ID und Secret aus der Google
      Cloud Console).
- [ ] Julian: eigenen Mailversand (SMTP, zum Beispiel Resend) in Supabase
      eintragen. Der eingebaute Versand schickt den E-Mail-Link nur an
      Mitglieder des Supabase-Teams und nur wenige pro Stunde. Fuer fremde
      Trucks reicht er nicht.
- [ ] Julian: eigene E-Mail in die Tabelle `admins`.

## Phase 15: Fotos pro Gericht (V25)

Groesste Luecke aus Phase 13: Gerichte hatten kein eigenes Foto, nur der
Truck selbst.

- [x] Spalte `foto` auf `menu_items` (wie beim Truck, Grenze 400 Zeichen).
      Nachtrag per `alter table ... add column if not exists`, damit das
      Schema auch auf dem schon eingerichteten Supabase-Projekt erneut
      durchlaeuft. Keine neue Regel noetig: `menu_schreiben` erlaubt dem
      Betreiber ohnehin jede Spalte seines eigenen Gerichts.
- [x] Derselbe Eimer `truck-fotos` wie beim Truck-Foto: die Regel prueft
      nur den ersten Teil des Pfades (die Truck-Kennung), nicht den
      Dateinamen. Ein Gerichtsfoto landet also im selben Ordner, keine
      neue Storage-Regel noetig.
- [x] Foto-Feld im Portal beim Bearbeiten eines Gerichts (wie beim Truck:
      waehlen, verkleinern, hochladen, entfernen). Braucht ein schon
      gespeichertes Gericht wegen dessen Kennung; bei einem neuen Gericht
      steht darum ein Hinweis statt des Feldes, bis es einmal gespeichert
      ist.
- [x] Miniatur in "Alle Gerichte" im Portal, Bild im Tagesmenü auf der
      Kundenseite und im Warenkorb (`.menu-foto`, 56 px, war in
      `style.css` schon vorbereitet, aber nirgends verdrahtet).
- [x] `reihe()` in `core.js` um ein optionales Element links erweitert,
      fuer die Miniatur in der Gerichtsliste.
- [x] Test `tests/portal.spec.js`: Foto hochladen, im Kundenmenü sehen,
      entfernen.

Gefunden beim Pruefen mit Screenshots: Der Demo-Datenspeicher (ohne
Supabase, fuer Tests und zum Ausprobieren) kappte das Foto eines Gerichts
auf 400 Zeichen wie die echte Datenbank-Spalte. Beim Demo-Truck selbst
gilt diese Grenze nicht, weil dort das Foto eine ganze `data:`-Adresse
ist (keine echte URL aus dem Speicher) und schon vor dieser Aenderung
unbegrenzt blieb. Die gleiche Ausnahme gilt jetzt auch fuers Gericht,
sonst war das Bild nach einem Neuladen der Seite kaputt (abgeschnittene
`data:`-Adresse, `naturalWidth` 0). In der echten Datenbank bleibt die
Grenze: dort ist das Foto eine kurze URL aus dem Speicher, keine
`data:`-Adresse.

Geprueft: 144 Tests gruen (6 vorbestehende Kartentests scheitern in
dieser Cloud-Sitzung mangels Netz zu `tiles.openfreemap.org`, unabhaengig
von dieser Aenderung, siehe `git stash` zum Vergleich). Screenshots
Desktop 1440 px und Handy 390 px, hell und dunkel: Foto-Feld im Portal,
Miniatur in der Gerichtsliste, Bild im Tagesmenü der Kundenseite.

## Phase 16: Desktop wie die bekannten Liefer-Apps (V26)

Vorlage war ein Screenshot von Uber Eats (Abholen) am Desktop.

- [x] Leiste oben ueber die ganze Breite: Marke, Standort, Suche, Bestellungen,
      Anmelden oder Profil, Warenkorb (mit Stueckzahl im Text, kein Abzeichen),
      Hell und Dunkel. Die Leiste unten in der Liste faellt am Desktop weg.
- [x] Liste links fest (halbe Breite), Karte rechts daneben statt darunter.
- [x] Trucks als Kacheln in zwei Spalten. Mit Foto oben das Foto, ohne Foto
      die Gerichte von heute mit Preisen. Darunter Name, «Offen bis» in Gruen,
      Kueche, Ort, Distanz.
- [x] Truck-Seite setzt den Truck immer auf die Karte, auch beim direkten
      Oeffnen ueber einen Link.
- [x] Handy unveraendert.
- [x] Fotos pro Gericht (Phase 15). Ohne Truckfoto zeigt die Kachel das erste
      Gerichtfoto.
- [x] V27: Im Portal erscheint nach den Pflichtschritten der Tipp «Foto vom
      Truck hochladen», solange weder Truck noch Gericht ein Foto haben.
- [x] V27: Warenkorb am Desktop: Balken mit Total und «Bestellen» war unten
      abgeschnitten (Liste war 64 px zu hoch). Sitzt jetzt buendig unten.
- Entscheid: Warenkorb und Bestellung bleiben am Desktop einspaltig in der
      Liste, rechts die Karte mit dem Truck. So macht es Uber Eats auch, eine
      zweite Spalte braucht es nicht.

## Phase 17: Rueckmeldung nach dem ersten Blick auf die echte Seite (V29)

- [x] Kopfleiste auf Tablet und schmalem Laptop (720 bis 900 px): Hell/Dunkel
      und Bestellungen fallen dort weg (beides im Profil), Standort heisst
      kurz «Standort» mit Pfeil nach unten, Suche kuerzer beschriftet.
      Vorher wurden Suche und Standort abgeschnitten.
- [x] Handy: Karten-Knoepfe und Ersatzkarte halten Abstand zur Notch
      (safe-area-inset-top). Der Quellenhinweis tat das schon.
- [x] Blatt auf dem Handy: Schatten nach oben, klare Kante zur Karte.
- [x] Leerer Zustand: Steht heute und morgen kein Truck da, ist «Ich habe
      einen Truck» der Hauptknopf (gefuellt). Abstand zum Text 24 px.
- [x] Quellenhinweis der Karte im Dunkeln mit dunklem Kasten.
- Entscheid: Kein Bild oder Symbol im leeren Zustand (Designregel: keine
      Icons als Dekoration). Handy behaelt die Leiste unten, Desktop die
      Leiste oben, wie bei Uber Eats. Anmelden und Hell/Dunkel stehen auf
      dem Handy im Profil, der Warenkorb erscheint als Balken, sobald etwas
      drin liegt. Die dunkle Karte wechselt schon mit.

## Phase 18: Testtrucks im echten Projekt

- [x] `supabase/95_testtrucks.sql`: sechs erfundene Trucks mit Gerichten,
      Tagesmenue und Standort fuer 14 Tage. Inhaber sind Zugaenge
      `@testtrucks.invalid` ohne Anmeldung. Beschreibung sagt «Testeintrag».
      Lokal gegen Postgres 16 mit dem ganzen Schema geprueft: laeuft
      zweimal hintereinander ohne Fehler, anonym sichtbar sind 6 Trucks,
      6 Standorte und 18 Gerichte fuer heute.
- [x] `supabase/96_testtrucks_weg.sql` entfernt alles wieder (geprueft).
- [x] `EINRICHTEN.md`: Google Cloud Console Schritt fuer Schritt, Testtrucks,
      Ablauf als Truck (eintragen, im Portal fuellen, als Betreiber pruefen).
- [ ] Julian: 95_testtrucks.sql ausfuehren, Google einschalten, eigene
      E-Mail in admins.

## Phase 19: «Wägeli» und Liste auf dem Handy (V30)

- [x] Kunde sieht «Wägeli» statt «Truck» (Liste, Suche, Truck-Seite,
      Warenkorb, leere Zustände). Portal, Verwaltung und Rechtstexte
      bleiben bei «Truck».
- [x] Handy: Knopf «Liste» und «Karte» unten in der Mitte, wechselt das
      Blatt zwischen ganz offen und klein. Nur auf der Startseite und nur,
      solange der Warenkorb leer ist. Desktop zeigt Liste und Karte schon
      nebeneinander.
- [x] 146 Tests gruen, Screenshots Handy hell und dunkel, Desktop.

## Phase 20: Bedienung wie gewohnt (V31)

- [x] Wägeli-Seite: Knopf «Warenkorb ansehen» klebt immer unten am Rand,
      wie bei Uber Eats, statt mitten im Inhalt zu schweben.
- [x] Name steht oben in der Kopfzeile erst, wenn der grosse Titel
      weggescrollt ist (wie auf dem iPhone). Nie mehr doppelt.
- [x] Kein Streifen Inhalt mehr unter dem Balken (Wägeli-Seite, Warenkorb).
- [x] 146 Tests gruen, Screenshots Handy hell und dunkel, Desktop.

## Phase 21: Anmelden, Wägeli eintragen, Standort (V32)

- [x] Profil ohne Konto ist eine klare Anmeldeseite: «Mit Google anmelden»
      für Kunden, darunter «Du hast ein Wägeli? Als Inhaber anmelden».
- [x] Eintragen als Inhaber mit Pflichtfeldern: Name des Wägeli, eigener
      Name, Telefon, E-Mail, mindestens ein Gericht mit Preis. Die Datenbank
      prüft dasselbe (`public.truck_anlegen`, neue Fassung mit 7 Feldern).
      Gerichte sind gleich im Tagesmenü von heute.
- [x] Name und E-Mail des Inhabers liegen in `truck_kontakt`, lesbar nur
      für den Inhaber und die Verwaltung (zwei neue Regeltests, total 30).
      Die Verwaltung zeigt sie im Truck-Fenster.
- [x] Nach dem Eintragen öffnet sich der Standort von selbst. Neu «Wie lange
      hier»: 1 Tag bis 2 Wochen auf einmal. Eigener Ort braucht eine Adresse.
- [x] Fehler gefunden und behoben: mit echter Datenbank zeigte die App
      Preise in Franken als Rappen an (CHF 0.17 statt CHF 16.50). Umrechnung
      jetzt in `data-supabase.js` an der Grenze.
- [ ] Julian: `supabase/00_alles.sql` im SQL Editor nochmals ausführen,
      danach `90_regeltests.sql` (30 bestanden). Bis dahin scheitert das
      Eintragen eines Wägeli mit der echten Datenbank.
- [ ] Später: Inhaber kann Name und E-Mail im Portal selbst ändern.
