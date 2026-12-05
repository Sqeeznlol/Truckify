-- Truckify, Phase 2: Bilder.
--
-- Ein oeffentlicher Eimer, ein Ordner je Truck. Der Pfad lautet
-- immer <truck_id>/<dateiname>. Wer den Truck fuehrt, schreibt in
-- seinen Ordner und in keinen anderen.
--
-- Das Bild wird im Browser neu gerechnet, bevor es hochgeht. Das
-- entfernt den Aufnahmeort und begrenzt die Groesse.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'truck-fotos', 'truck-fotos', true, 2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Der erste Teil des Pfades ist die Truck-Kennung.
create or replace function public.foto_ordner_gehoert_mir(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  begin
    v_id := (storage.foldername(p_name))[1]::uuid;
  exception when others then
    return false;
  end;
  return public.ist_mein_truck(v_id) or public.ist_admin();
end;
$$;

revoke all on function public.foto_ordner_gehoert_mir(text) from public;
grant execute on function public.foto_ordner_gehoert_mir(text) to authenticated;

drop policy if exists truck_fotos_lesen on storage.objects;
create policy truck_fotos_lesen on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'truck-fotos');

drop policy if exists truck_fotos_schreiben on storage.objects;
create policy truck_fotos_schreiben on storage.objects
  for insert to authenticated
  with check (bucket_id = 'truck-fotos' and public.foto_ordner_gehoert_mir(name));

drop policy if exists truck_fotos_ersetzen on storage.objects;
create policy truck_fotos_ersetzen on storage.objects
  for update to authenticated
  using (bucket_id = 'truck-fotos' and public.foto_ordner_gehoert_mir(name))
  with check (bucket_id = 'truck-fotos' and public.foto_ordner_gehoert_mir(name));

drop policy if exists truck_fotos_loeschen on storage.objects;
create policy truck_fotos_loeschen on storage.objects
  for delete to authenticated
  using (bucket_id = 'truck-fotos' and public.foto_ordner_gehoert_mir(name));
