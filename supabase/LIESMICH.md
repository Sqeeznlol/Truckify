# supabase

Hier kommt in Phase 2 das Schema, die Zugriffsregeln (RLS) und die Datenbank-Funktionen als SQL hinein.

Massgebend ist die Schnittstelle in `app/js/data.js`: Dieselben Aufrufe mit denselben Regeln, nur in der Datenbank statt im Browser. Preis, Total, Abholnummer und Statuswechsel rechnet und prüft die Datenbank, nie der Client.

Dafür braucht es ein Supabase-Projekt in der Region Zürich. Schlüssel gehören in `.env`, nie ins Repo.
