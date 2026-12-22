-- Force trip deletion through the owner-checked RPC so Storage cleanup cannot be bypassed
-- by a direct PostgREST DELETE on public.trips.

revoke delete on table public.trips from public, anon, authenticated;

create or replace function public.delete_trip(p_trip_id uuid)
returns void
language plpgsql
security definer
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
