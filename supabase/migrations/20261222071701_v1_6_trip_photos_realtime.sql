do $publication$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'trip_photos'
  ) then
    alter publication supabase_realtime add table public.trip_photos;
  end if;
end;
$publication$;
