-- Laag V2.0: safe, atomic trip ownership handover.
-- A trip has exactly one owner membership. Ordinary member management can
-- change editor/viewer access, but only this owner-checked RPC can transfer it.

create unique index if not exists trip_members_one_owner_per_trip_idx
  on public.trip_members (trip_id)
  where role = 'owner';

-- The browser may change only a member's role. It cannot move memberships
-- between trips or change their user identity / join timestamp.
revoke update on table public.trip_members from public, anon, authenticated;
revoke update (trip_id, user_id, role, joined_at)
  on table public.trip_members from public, anon, authenticated;
grant update (role) on table public.trip_members to authenticated;

-- Bootstrap inserts may only create the current trip owner's owner row.
drop policy if exists owner_add_members on public.trip_members;
create policy owner_add_members
on public.trip_members
for insert to authenticated
with check (
  (select private.is_trip_owner(trip_id))
  and user_id = (select auth.uid())
  and role = 'owner'
  and exists (
    select 1
    from public.trips t
    where t.id = trip_members.trip_id
      and t.owner_id = (select auth.uid())
      and t.archived_at is null
      and t.deletion_started_at is null
  )
);

-- Ordinary owner-side role edits are limited to other members and can never
-- manufacture a second owner. Ownership itself changes only through the RPC.
drop policy if exists owner_change_members on public.trip_members;
create policy owner_change_members
on public.trip_members
for update to authenticated
using (
  (select private.is_trip_owner(trip_id))
  and user_id <> (select auth.uid())
  and exists (
    select 1
    from public.trips t
    where t.id = trip_members.trip_id
      and t.owner_id = (select auth.uid())
      and t.archived_at is null
      and t.deletion_started_at is null
  )
)
with check (
  (select private.is_trip_owner(trip_id))
  and user_id <> (select auth.uid())
  and role in ('editor', 'viewer')
  and exists (
    select 1
    from public.trips t
    where t.id = trip_members.trip_id
      and t.owner_id = (select auth.uid())
      and t.archived_at is null
      and t.deletion_started_at is null
  )
);

drop policy if exists owner_remove_members on public.trip_members;
create policy owner_remove_members
on public.trip_members
for delete to authenticated
using (
  (select private.is_trip_owner(trip_id))
  and user_id <> (select auth.uid())
  and role <> 'owner'
  and exists (
    select 1
    from public.trips t
    where t.id = trip_members.trip_id
      and t.owner_id = (select auth.uid())
      and t.archived_at is null
      and t.deletion_started_at is null
  )
);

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

  -- Lock the trip first so handover, archive, restore and deletion preparation
  -- serialize against one another.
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

  -- Lock both membership rows in a stable order to avoid races with role
  -- changes or member removal while the transfer is in progress.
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

  update public.trips
  set owner_id = p_new_owner_id,
      updated_at = now()
  where id = p_trip_id
    and owner_id = v_caller;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Trip ownership changed concurrently. No ownership was changed.';
  end if;

  return p_new_owner_id;
end;
$function$;

revoke all on function private.transfer_trip_ownership(uuid, uuid) from public, anon;
grant execute on function private.transfer_trip_ownership(uuid, uuid) to authenticated;

create or replace function public.transfer_trip_ownership(
  p_trip_id uuid,
  p_new_owner_id uuid
)
returns uuid
language sql
security invoker
set search_path = ''
as $function$
  select private.transfer_trip_ownership(p_trip_id, p_new_owner_id);
$function$;

revoke all on function public.transfer_trip_ownership(uuid, uuid) from public, anon;
grant execute on function public.transfer_trip_ownership(uuid, uuid) to authenticated;
