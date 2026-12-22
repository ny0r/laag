-- Laag V1.9: reversible trip archiving.
-- Archived trip data remains available to existing members. Writes are disabled
-- through RLS until the owner restores the workspace.

alter table public.trips
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references auth.users(id) on delete set null;

create index if not exists trips_archived_created_idx
  on public.trips (archived_at desc, created_at desc)
  where archived_at is not null;

create or replace function private.is_trip_archived(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.trips t
    where t.id = p_trip_id
      and t.archived_at is not null
  );
$function$;

revoke all on function private.is_trip_archived(uuid) from public, anon;
grant execute on function private.is_trip_archived(uuid) to authenticated;

-- Keep the existing membership and role checks, but make an archived trip
-- read-only for owners and editors as well as viewers.
create or replace function private.can_edit_trip(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.trip_members tm
    join public.trips t on t.id = tm.trip_id
    where tm.trip_id = p_trip_id
      and tm.user_id = (select auth.uid())
      and tm.role in ('owner','editor')
      and t.archived_at is null
  );
$function$;

revoke all on function private.can_edit_trip(uuid) from public, anon;
grant execute on function private.can_edit_trip(uuid) to authenticated;

create or replace function private.archive_trip(p_trip_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_caller uuid := (select auth.uid());
  v_owner_id uuid;
  v_deletion_started_at timestamptz;
  v_archived_at timestamptz;
begin
  if v_caller is null then
    raise exception 'You must sign in to archive a trip.';
  end if;
  if p_trip_id is null then
    raise exception 'A trip is required.';
  end if;

  select t.owner_id, t.deletion_started_at, t.archived_at
    into v_owner_id, v_deletion_started_at, v_archived_at
  from public.trips t
  where t.id = p_trip_id
  for update;

  if not found or v_owner_id is distinct from v_caller then
    raise exception 'Only the trip owner can archive this trip.';
  end if;
  if v_deletion_started_at is not null then
    raise exception 'A trip being permanently deleted cannot be archived.';
  end if;
  if v_archived_at is not null then
    raise exception 'This trip is already archived.';
  end if;

  update public.trips
  set archived_at = now(),
      archived_by = v_caller,
      updated_at = now()
  where id = p_trip_id;
end;
$function$;

create or replace function private.restore_trip(p_trip_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_caller uuid := (select auth.uid());
  v_owner_id uuid;
  v_deletion_started_at timestamptz;
  v_archived_at timestamptz;
begin
  if v_caller is null then
    raise exception 'You must sign in to restore a trip.';
  end if;
  if p_trip_id is null then
    raise exception 'A trip is required.';
  end if;

  select t.owner_id, t.deletion_started_at, t.archived_at
    into v_owner_id, v_deletion_started_at, v_archived_at
  from public.trips t
  where t.id = p_trip_id
  for update;

  if not found or v_owner_id is distinct from v_caller then
    raise exception 'Only the trip owner can restore this trip.';
  end if;
  if v_deletion_started_at is not null then
    raise exception 'A trip being permanently deleted cannot be restored.';
  end if;
  if v_archived_at is null then
    raise exception 'This trip is not archived.';
  end if;

  update public.trips
  set archived_at = null,
      archived_by = null,
      updated_at = now()
  where id = p_trip_id;
end;
$function$;

revoke all on function private.archive_trip(uuid) from public, anon;
revoke all on function private.restore_trip(uuid) from public, anon;
grant execute on function private.archive_trip(uuid) to authenticated;
grant execute on function private.restore_trip(uuid) to authenticated;

-- Expose only SECURITY INVOKER wrappers through PostgREST. The privileged
-- implementations stay in the unexposed private schema and check auth.uid().
create or replace function public.archive_trip(p_trip_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $function$
  select private.archive_trip(p_trip_id);
$function$;

create or replace function public.restore_trip(p_trip_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $function$
  select private.restore_trip(p_trip_id);
$function$;

revoke all on function public.archive_trip(uuid) from public, anon;
revoke all on function public.restore_trip(uuid) from public, anon;
grant execute on function public.archive_trip(uuid) to authenticated;
grant execute on function public.restore_trip(uuid) to authenticated;

-- Trip metadata can only be changed by the active owner. The RPCs above own
-- the archived_at transition so a direct PostgREST update cannot bypass it.
drop policy if exists trips_owner_update on public.trips;
create policy trips_owner_update
on public.trips
for update to authenticated
using (
  (select private.is_trip_owner(id))
  and (select private.can_edit_trip(id))
)
with check (
  (select private.is_trip_owner(id))
  and (select private.can_edit_trip(id))
);

-- Preserve the owner bootstrap insert used immediately after trip creation,
-- but prevent new memberships or role changes on archived/deleting trips.
drop policy if exists owner_add_members on public.trip_members;
create policy owner_add_members
on public.trip_members
for insert to authenticated
with check (
  (select private.is_trip_owner(trip_id))
  and user_id = (select auth.uid())
  and exists (
    select 1
    from public.trips t
    where t.id = trip_members.trip_id
      and t.archived_at is null
      and t.deletion_started_at is null
  )
);

drop policy if exists owner_change_members on public.trip_members;
create policy owner_change_members
on public.trip_members
for update to authenticated
using (
  (select private.is_trip_owner(trip_id))
  and exists (
    select 1 from public.trips t
    where t.id = trip_members.trip_id
      and t.archived_at is null
      and t.deletion_started_at is null
  )
)
with check (
  (select private.is_trip_owner(trip_id))
  and exists (
    select 1 from public.trips t
    where t.id = trip_members.trip_id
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
  and role <> 'owner'
  and exists (
    select 1 from public.trips t
    where t.id = trip_members.trip_id
      and t.archived_at is null
      and t.deletion_started_at is null
  )
);

-- Existing invite links become unusable while a trip is archived. The links
-- remain stored, so after restoration they work only until their original
-- one-time expiry; owners can still revoke them on an active trip.
drop policy if exists owner_create_invites on public.trip_invites;
create policy owner_create_invites
on public.trip_invites
for insert to authenticated
with check (
  (select private.is_trip_owner(trip_id))
  and (select private.can_edit_trip(trip_id))
  and created_by = (select auth.uid())
);

drop policy if exists owner_delete_invites on public.trip_invites;
create policy owner_delete_invites
on public.trip_invites
for delete to authenticated
using (
  (select private.is_trip_owner(trip_id))
  and (select private.can_edit_trip(trip_id))
);

-- Comments remain visible, but no member or author can add, edit, or delete
-- notes until the trip is restored.
drop policy if exists comments_member_add on public.trip_comments;
create policy comments_member_add
on public.trip_comments
for insert to authenticated
with check (
  (select private.is_trip_member(trip_id))
  and not (select private.is_trip_archived(trip_id))
  and author_id = (select auth.uid())
  and exists (
    select 1 from public.trips t
    where t.id = trip_comments.trip_id
      and t.deletion_started_at is null
  )
);

drop policy if exists comments_author_or_owner_update on public.trip_comments;
create policy comments_author_or_owner_update
on public.trip_comments
for update to authenticated
using (
  not (select private.is_trip_archived(trip_id))
  and (select private.is_trip_member(trip_id))
  and exists (
    select 1 from public.trips t
    where t.id = trip_comments.trip_id
      and t.deletion_started_at is null
  )
  and (
    author_id = (select auth.uid())
    or (select private.is_trip_owner(trip_id))
  )
)
with check (
  not (select private.is_trip_archived(trip_id))
  and (select private.is_trip_member(trip_id))
  and exists (
    select 1 from public.trips t
    where t.id = trip_comments.trip_id
      and t.deletion_started_at is null
  )
  and (
    (author_id = (select auth.uid()) and (select private.is_trip_member(trip_id)))
    or (select private.is_trip_owner(trip_id))
  )
);

drop policy if exists comments_author_or_owner_delete on public.trip_comments;
create policy comments_author_or_owner_delete
on public.trip_comments
for delete to authenticated
using (
  not (select private.is_trip_archived(trip_id))
  and (select private.is_trip_member(trip_id))
  and exists (
    select 1 from public.trips t
    where t.id = trip_comments.trip_id
      and t.deletion_started_at is null
  )
  and (
    author_id = (select auth.uid())
    or (select private.is_trip_owner(trip_id))
  )
);

-- Voting also becomes read-only while archived. Members can still inspect
-- questions and vote totals; existing votes are not removed.
drop policy if exists members_vote_self on public.poll_votes;
create policy members_vote_self
on public.poll_votes
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.polls p
    join public.poll_options o on o.poll_id = p.id
    join public.trips t on t.id = p.trip_id
    where p.id = poll_votes.poll_id
      and o.id = poll_votes.option_id
      and p.is_closed = false
      and t.archived_at is null
      and t.deletion_started_at is null
      and (select private.is_trip_member(p.trip_id))
  )
);

drop policy if exists members_change_own_vote on public.poll_votes;
create policy members_change_own_vote
on public.poll_votes
for update to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.polls p
    join public.trips t on t.id = p.trip_id
    where p.id = poll_votes.poll_id
      and t.archived_at is null
      and t.deletion_started_at is null
      and (select private.is_trip_member(p.trip_id))
  )
)
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.polls p
    join public.poll_options o on o.poll_id = p.id
    join public.trips t on t.id = p.trip_id
    where p.id = poll_votes.poll_id
      and o.id = poll_votes.option_id
      and p.is_closed = false
      and t.archived_at is null
      and t.deletion_started_at is null
      and (select private.is_trip_member(p.trip_id))
  )
);

drop policy if exists members_remove_own_vote on public.poll_votes;
create policy members_remove_own_vote
on public.poll_votes
for delete to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.polls p
    join public.trips t on t.id = p.trip_id
    where p.id = poll_votes.poll_id
      and t.archived_at is null
      and t.deletion_started_at is null
      and (select private.is_trip_member(p.trip_id))
  )
);

-- Reject unused invitations while archived or while deletion cleanup is active.
create or replace function private.accept_trip_invite(p_token_hash text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  invite_row public.trip_invites%rowtype;
  caller uuid := (select auth.uid());
begin
  if caller is null then
    raise exception 'You must sign in before joining a trip.';
  end if;
  if p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'This invitation link is invalid.';
  end if;

  select i.* into invite_row
  from public.trip_invites i
  join public.trips t on t.id = i.trip_id
  where i.token_hash = p_token_hash
    and i.accepted_at is null
    and i.expires_at > now()
    and t.archived_at is null
    and t.deletion_started_at is null
  for update of i, t;

  if not found then
    raise exception 'This invitation has expired, has already been used, or its trip is unavailable.';
  end if;

  insert into public.trip_members(trip_id, user_id, role)
  values (invite_row.trip_id, caller, 'editor')
  on conflict (trip_id, user_id) do nothing;

  update public.trip_invites
  set accepted_at = now()
  where id = invite_row.id;

  return invite_row.trip_id;
end;
$function$;

revoke all on function private.accept_trip_invite(text) from public, anon;
grant execute on function private.accept_trip_invite(text) to authenticated;


-- Keep archive metadata out of ordinary PostgREST writes. Trip creation and
-- detail editing use narrow column grants; archive/restore use the RPCs above.
revoke insert, update on public.trips from public, anon, authenticated;
grant insert (
  name, destination, description, start_date, end_date,
  budget_amount, currency_code, owner_id
) on public.trips to authenticated;
grant update (
  name, destination, description, start_date, end_date,
  budget_amount, currency_code, updated_at
) on public.trips to authenticated;

-- Trip deletion preparation also changes a protected lifecycle column, so
-- execute it as a tightly scoped owner-checking function instead of granting
-- authenticated users direct update access to deletion_started_at.
create or replace function private.begin_trip_deletion(p_trip_id uuid)
returns void
language plpgsql
security definer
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
    and t.archived_at is null
  returning t.id into v_trip_id;

  if v_trip_id is null then
    raise exception 'Only the active trip owner can prepare this trip for deletion.';
  end if;
end;
$function$;

revoke all on function private.begin_trip_deletion(uuid) from public, anon;
grant execute on function private.begin_trip_deletion(uuid) to authenticated;

create or replace function public.begin_trip_deletion(p_trip_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $function$
  select private.begin_trip_deletion(p_trip_id);
$function$;

revoke all on function public.begin_trip_deletion(uuid) from public, anon;
grant execute on function public.begin_trip_deletion(uuid) to authenticated;
