#!/usr/bin/env bash
# Erzeugt supabase/00_alles.sql aus den einzelnen Dateien.
set -e
cd "$(dirname "$0")/.."
{
  sed -n '1,/=== ab hier erzeugt ===/p' supabase/00_alles.sql
  cat supabase/01_schema.sql supabase/02_rls.sql supabase/03_funktionen.sql \
      supabase/04_storage.sql supabase/05_push.sql supabase/06_turnstile.sql
} > supabase/00_alles.sql.neu
mv supabase/00_alles.sql.neu supabase/00_alles.sql
echo "supabase/00_alles.sql erzeugt"
