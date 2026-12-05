# Truckify online stellen

Diese Anleitung ist für Julian. Die Schritte brauchen Konten und Zahlungsmittel und kann Claude nicht für dich erledigen.

## 1. Cloudflare Pages verbinden

1. Auf <https://dash.cloudflare.com> anmelden, links **Workers & Pages**, dann **Create** und **Pages**.
2. **Connect to Git** wählen und das private Repo `Sqeeznlol/Truckify` freigeben.
3. Einstellungen beim Anlegen:

| Feld | Wert |
| --- | --- |
| Production branch | `claude/fervent-pasteur-tfdoyw` |
| Framework preset | `None` |
| Build command | leer lassen |
| Build output directory | `app` |
| Root directory | leer lassen |

Es gibt keinen Build-Schritt. Cloudflare nimmt den Ordner `app` so, wie er im Repo liegt.

Im Repo gibt es bisher nur den Arbeits-Branch. Sobald du ihn auf GitHub nach `main` übernommen hast, stellst du den Production branch in Cloudflare unter **Settings** und **Builds & deployments** auf `main` um.

4. **Save and Deploy**. Nach ein bis zwei Minuten läuft die App unter `truckify-xyz.pages.dev`.

Die Dateien `app/_headers` und `app/_redirects` werden von Cloudflare automatisch gelesen. `_headers` setzt die Sicherheitsregeln, `_redirects` schickt jede unbekannte Adresse auf die App statt auf eine Fehlerseite.

## 2. Domain truckify.ch

1. Die Domain bei einem Schweizer Anbieter kaufen, zum Beispiel Infomaniak oder Hostpoint. Rund CHF 15.00 im Jahr.
2. In Cloudflare unter **Websites** die Domain hinzufügen und die beiden Nameserver übernehmen, die Cloudflare nennt.
3. Beim Anbieter der Domain die Nameserver auf die von Cloudflare umstellen. Das dauert bis zu 24 Stunden.
4. Im Pages-Projekt unter **Custom domains** `truckify.ch` und `www.truckify.ch` eintragen. Das Zertifikat kommt von selbst.

## 3. Vor dem echten Start

In `app/js/konfig.js` eintragen:

- `betreiber`: Verantwortlich, Adresse, E-Mail, Telefon, Handelsregister. Ohne diese Angaben zeigt die App auf der Impressum-Seite einen Hinweis.
- `beispielDaten: false`, sobald echte Trucks eingetragen sind. Vorhandene Beispiele lassen sich auch in der Verwaltung unter **Einstellungen** entfernen.
- `supabase.url` und `supabase.anonKey`, sobald Phase 2 steht. Nur der öffentliche anon-Schlüssel. Der Schlüssel `service_role` gehört nie in diese Datei.

Impressum und Datenschutz danach rechtlich prüfen lassen. Die Texte stehen in `app/js/customer.js`.

Die Verwaltung zeigt unter **Einstellungen** eine Liste, was davon noch offen ist.

## 4. Auf dem Handy installieren

- **iPhone**: Safari öffnen, Teilen-Knopf, **Zum Home-Bildschirm**. Chrome auf dem iPhone kann das nicht.
- **Android**: Chrome öffnet von selbst einen Hinweis **App installieren**, sonst über das Menü **Zum Startbildschirm hinzufügen**.

Nach dem Installieren startet die App ohne Adresszeile. Sie funktioniert auch ohne Netz, dann allerdings ohne Kartenkacheln.
