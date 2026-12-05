# Werkzeug

Skripte, die Daten für die App erzeugen. Sie laufen nicht beim Bauen oder
Veröffentlichen, sondern nur von Hand, wenn die Daten neu sollen.

## Die Karte

`app/data/karte-ch.json` ist die Landkarte für die Ersatzkarte
(`app/js/karte-ersatz.js`): Landesfläche, Nachbarländer, Kantonsgrenzen,
Seen, Flüsse, Seenamen und 1624 Orte mit Einwohnerzahl. Alles ist schon
in die Bildkoordinaten der Karte gerechnet und als SVG-Pfad abgelegt, der
Browser rechnet nichts mehr.

Neu erzeugen:

```
werkzeug/karte-neu.sh
```

Das lädt die Rohdaten (rund 90 MB, einmalig nach `/tmp/truckify-karte-roh`)
und schreibt `app/data/karte-ch.json`.

### Quellen

- **Natural Earth 1:10m** (`naturalearth`, gemeinfrei): Landesgrenzen,
  Kantone, Seen, Flüsse. Natural Earth nennt den Lago Maggiore
  fälschlich Lago di Como, das Skript korrigiert es anhand der Lage.
- **GeoNames** (CC BY 4.0): Orte mit Einwohnerzahl. Die Schreibweise
  kommt wo möglich aus `app/data/orte.json`, damit Karte und Ortssuche
  denselben Namen zeigen.

Beide Quellen stehen in der App unten rechts auf der Karte. Die Nennung
von GeoNames ist von der Lizenz verlangt und darf nicht weg.

### Was die Karte nicht hat

Keine Strassen, keine Gemeindegrenzen, keine Höhen. Natural Earth ist für
Strassen zu grob, und für Foodtrucks genügt die Übersicht. Wer mehr will,
nimmt swisstopo swissTLMRegio, das sind aber mehrere hundert MB.
