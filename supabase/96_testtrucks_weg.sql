-- Entfernt alle Testtrucks aus 95_testtrucks.sql samt Gerichten,
-- Tagesmenue, Standorten und Bestellungen an diese Trucks.
-- Vor dem echten Start im SQL Editor ausfuehren.

delete from auth.users where email like '%@testtrucks.invalid';
