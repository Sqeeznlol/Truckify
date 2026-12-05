# app/lib

Fremde Bibliotheken, fest eingebaut. Die App lädt zur Laufzeit nichts
von fremden Adressen ausser den Kartenkacheln.

| Datei | Herkunft | Fassung |
| --- | --- | --- |
| `maplibre-gl.js`, `maplibre-gl.css` | MapLibre GL JS | 5.6.1 |
| `supabase.js` | `@supabase/supabase-js` | 2.120.0 |

`supabase.js` ist ein Bündel aus einer Datei, damit die App ohne
Build-Schritt auskommt. So wurde es erzeugt:

```bash
npm i @supabase/supabase-js@2 esbuild
echo "export { createClient } from '@supabase/supabase-js';" > ein.js
npx esbuild ein.js --bundle --format=esm --platform=browser \
  --target=es2022 --minify --legal-comments=none --outfile=supabase.js
```

Für eine neue Fassung dieselben Befehle mit der neuen Nummer laufen
lassen und die Datei hier ersetzen.
