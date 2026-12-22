-- V2.0 follow-up: honor the existing owner-membership guard trigger.
-- Move trips.owner_id inside the transaction before changing membership roles.
-- The guard trigger can then validate each row against the new trip owner.

create or replace function private.transfer_trip_ownership(
  p_trip_id uuid,
  p_new_owner_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_caller uuid := (select auth.uid());
  v_owner_id uuid;
  v_archived_at timestamptz;
  v_deletion_started_at timestamptz;
  v_target_role text;
  v_rows integer;
begin
  if v_caller is null then
    raise exception 'You must sign in to transfer trip ownership.';
  end if;

  if p_trip_id is null or p_new_owner_id is null or p_new_owner_id = v_caller then
    raise exception 'Choose another existing trip member as the new owner.';
  end if;

  select t.owner_id, t.archived_at, t.deletion_started_at
    into v_owner_id, v_archived_at, v_deletion_started_at
  from public.trips t
  where t.id = p_trip_id
  for update;

  if not found or v_owner_id is distinct from v_caller then
    raise exception 'Only the current trip owner can transfer ownership.';
  end if;

  if v_archived_at is not null or v_deletion_started_at is not null then
    raise exception 'Restore the trip and finish any deletion before transferring ownership.';
  end if;

  perform tm.user_id
  from public.trip_members tm
  where tm.trip_id = p_trip_id
    and tm.user_id in (v_caller, p_new_owner_id)
  order by tm.user_id
  for update;

  select tm.role
    into v_target_role
  from public.trip_members tm
  where tm.trip_id = p_trip_id
    and tm.user_id = p_new_owner_id
  for update;

  if not found or v_target_role not in ('editor', 'viewer') then
    raise exception 'The new owner must already be an editor or viewer in this trip.';
  end if;

  -- The legacy guard_trip_member_roles trigger consults trips.owner_id for
  -- every membership update. Change that source of truth first, then demote
  -- the previous owner and promote the selected member, all within this
  -- function's transaction and under the row locks above.
  update public.trips
  set owner_id = p_new_owner_id,
      updated_at = now()
  where id = p_trip_id
    and owner_id = v_caller;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Trip ownership changed concurrently. No ownership was changed.';
  end if;

  update public.trip_members
  set role = 'editor'
  where trip_id = p_trip_id
    and user_id = v_caller
    and role = 'owner';
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'The current owner membership is inconsistent. No ownership was changed.';
  end if;

  update public.trip_members
  set role = 'owner'
  where trip_id = p_trip_id
    and user_id = p_new_owner_id
    and role in ('editor', 'viewer');
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'The selected member could not become the owner. No ownership was changed.';
  end if;

  return p_new_owner_id;
end;
$function$;

revoke all on function private.transfer_trip_ownership(uuid, uuid) from public, anon;
grant execute on function private.transfer_trip_ownership(uuid, uuid) to authenticated;
