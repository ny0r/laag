-- Owner-only trip deletion. Storage objects must be removed through the Storage API
-- before calling this function; relational trip records cascade automatically.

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

  if not exists (
    select 1 from public.trips t
    where t.id = p_trip_id
      and t.owner_id = (select auth.uid())
  ) then
    raise exception 'Only the trip owner can delete this trip.';
  end if;

  delete from public.trips t
  where t.id = p_trip_id
    and t.owner_id = (select auth.uid())
  returning t.id into v_deleted_id;

  if v_deleted_id is null then
    raise exception 'The trip could not be deleted. Refresh and try again.';
  end if;
end;
$function$;

revoke all on function public.delete_trip(uuid) from public, anon;
grant execute on function public.delete_trip(uuid) to authenticated;
