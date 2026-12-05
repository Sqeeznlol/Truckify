# Online-Zahlung mit Twint

Stand 05.12.2026. Noch nicht gebaut, weil es einen Händlervertrag
braucht. Das entscheidet Julian.

## Warum noch nichts im Code steht

Twint lässt sich nicht ohne Vertrag einbauen. Jeder Weg führt über einen
Anbieter, der den Vertrag mit Twint hält und die Zahlung abwickelt. Ohne
Konto gibt es keine Schlüssel, ohne Schlüssel keine Prüfung, und eine
Zahlung, die niemand prüft, ist schlimmer als keine.

## Zwei Wege

**Payrexx** (Thun). Kein Monatsabo nötig, Konto in Minuten, fertige
Bezahlseite. Für kleine Beträge und viele kleine Trucks der naheliegende
Weg. Herstellerangabe für Twint: rund 1.25 % pro Transaktion, dazu je
nach Produkt und Tarif CHF 0.00 bis 0.18 fix. Die Angaben auf den
deutschen und englischen Seiten widersprechen sich, also vor der
Entscheidung direkt nachfragen.

**Datatrans** (Zürich). Der grössere, ältere Anbieter, technisch sehr
solide, aber auf grössere Händler ausgelegt, mit monatlicher
Grundgebühr. Lohnt sich erst bei Menge.

Empfehlung: mit Payrexx starten. Der Wechsel später kostet wenig, weil
die Zahlung ohnehin hinter einer eigenen Schnittstelle liegt.

## Was im Code dazukommt, wenn der Vertrag steht

1. `orders` bekommt `zahlung_art` (bar, twint) und `zahlung_status`
   (offen, bezahlt, zurück). Beides setzt nur die Datenbank.
2. Edge-Funktion `zahlung-starten`: rechnet das Total aus der Bestellung
   neu, legt beim Anbieter eine Zahlung an, gibt die Bezahl-Adresse
   zurück. Der Browser nennt nie einen Betrag.
3. Edge-Funktion `zahlung-webhook`: nimmt die Meldung des Anbieters,
   prüft die Signatur, setzt `zahlung_status`. Erst danach sieht der
   Truck die Bestellung als bezahlt.
4. Der Truck nimmt eine bezahlte Bestellung nicht mehr einfach ab,
   sondern storniert mit Rückzahlung. Das braucht eine eigene Funktion.
5. Die Auszahlung an die Trucks ist die eigentliche Frage: zahlt jeder
   Truck selbst an Twint, oder kassiert Truckify und zahlt weiter? Das
   Zweite ist bewilligungspflichtig. Zuerst klären, dann bauen.

Bis dahin bleibt es bei «Zahlung vor Ort», wie es im Truck-Profil steht.

## Quellen

- [Payrexx, Preise](https://payrexx.com/en-ch/preise)
- [Payrexx, Twint annehmen](https://payrexx.com/en-ch/products/paymentmethods/twint)
- [Twint, Gebühren für Geschäftskunden](https://www.twint.ch/en/business-customers/twint-fees/)
