# Truckify online stellen

Diese Anleitung ist für Julian. Die Schritte brauchen Konten und Zahlungsmittel und kann Claude nicht für dich erledigen.

## Reihenfolge

1. Datenbank einrichten (unten, Schritt 0)
2. Cloudflare Pages verbinden (Schritt 1)
3. Domain verbinden (Schritt 2)
4. Angaben eintragen und Beispiele entfernen (Schritt 3)
5. Auf dem Handy prüfen (Schritt 4)
6. Freiwillig: Meldungen und Schutz vor Missbrauch (Schritt 5)

## 0. Datenbank einrichten

Im Supabase-Projekt (`udnhdfkppdoqipdiapui`) unter **SQL Editor**:

1. `supabase/00_alles.sql` öffnen, ganzen Inhalt einfügen, **Run**. Das
legt Tabellen, Zugriffsregeln, Funktionen, den Foto-Speicher und die
Teile für Phase 4 an. Mehrfach ausführen schadet nicht.
2. `supabase/90_regeltests.sql` einfügen und ausführen. Am Ende muss
`Ergebnis: 26 bestanden, 0 fehlgeschlagen` stehen.
3. Die eigene E-Mail als Betreiber eintragen:

```sql
insert into public.admins (email) values ('deine@adresse.ch');
```

4. Unter **Authentication**, **Providers** einschalten:
**Anonymous sign-ins** und **Email** mit Magic Link.
5. Unter **Project Settings**, **API** die **Project URL** und den
**anon public**-Schlüssel kopieren und in `app/js/konfig.js` unter
`supabase` eintragen. Nur diesen Schlüssel. `service_role` gehört nie
in diese Datei und nie in den Chat.

Danach läuft die App gegen die Datenbank statt gegen Beispiel-Daten.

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

## 5. Freiwillig: Meldungen und Schutz vor Missbrauch

Beides ist gebaut, aber erst scharf, wenn die Schlüssel stehen. Ohne sie
läuft die App normal weiter. Die genauen Schritte stehen in
`supabase/LIESMICH.md`:

- **Push-Meldungen**: VAPID-Schlüssel erzeugen, Funktion `push-senden`
veröffentlichen, vier Secrets setzen, `pg_net` einschalten, zwei
Einträge in den Vault. Öffentlichen Schlüssel in `app/js/konfig.js`.
- **Turnstile**: Site bei Cloudflare anlegen, Funktion
`turnstile-pruefen` veröffentlichen, Secret setzen, Sitekey in
`app/js/konfig.js`, dann im Vault `turnstile_an` auf `ja`.

Wichtig beim Schutz: erst scharf schalten, wenn Sitekey und Secret
stehen. Sonst kommt keine Bestellung mehr durch.

## Was dann noch offen bleibt

- Online-Zahlung mit Twint. Braucht einen Händlervertrag, Stand und
Empfehlung in `ZAHLUNG.md`.
- Impressum und Datenschutz rechtlich prüfen lassen.
