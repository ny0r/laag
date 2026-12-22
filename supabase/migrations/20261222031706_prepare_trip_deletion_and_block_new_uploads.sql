-- Make trip storage cleanup retryable and prevent uploads racing with deletion.
alter table public.trips
  add column if not exists deletion_started_at timestamptz;

create or replace function public.begin_trip_deletion(p_trip_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_trip_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'You must sign in to delete a trip.';
  end if;

  update public.trips t
  set deletion_started_at = coalesce(t.deletion_started_at, now())
  where t.id = p_trip_id
    and t.owner_id = (select auth.uid())
  returning t.id into v_trip_id;

  if v_trip_id is null then
    raise exception 'Only the trip owner can prepare this trip for deletion.';
  end if;
end;
$function$;

revoke all on function public.begin_trip_deletion(uuid) from public, anon;
grant execute on function public.begin_trip_deletion(uuid) to authenticated;

create or replace function public.delete_trip(p_trip_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_deleted_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'You must sign in to delete a trip.';
  end if;

  if p_trip_id is null then
    raise exception 'A trip is required.';
  end if;

  delete from public.trips t
  where t.id = p_trip_id
    and t.owner_id = (select auth.uid())
    and t.deletion_started_at is not null
  returning t.id into v_deleted_id;

  if v_deleted_id is null then
    raise exception 'Only the owner can finish a prepared trip deletion. Start the deletion again and retry.';
  end if;
end;
$function$;

revoke all on function public.delete_trip(uuid) from public, anon;
grant execute on function public.delete_trip(uuid) to authenticated;

drop policy if exists trip_files_editor_upload on storage.objects;
create policy trip_files_editor_upload
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'trip-files'
  and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and (select private.can_edit_trip(((storage.foldername(objects.name))[1])::uuid))
  and exists (
    select 1 from public.trips t
    where t.id = ((storage.foldername(objects.name))[1])::uuid
      and t.deletion_started_at is null
  )
);
