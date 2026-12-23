-- Laag V2.2: strict viewer read-only permissions and least-privilege API grants.
-- Viewers may read shared trip data, but only owners and editors may write it.
-- These checks remain effective when requests bypass the browser UI.

drop policy if exists comments_member_add on public.trip_comments;
drop policy if exists comments_author_or_owner_update on public.trip_comments;
drop policy if exists comments_author_or_owner_delete on public.trip_comments;

create policy comments_editor_add
on public.trip_comments
for insert to authenticated
with check (
  (select private.can_edit_trip(trip_comments.trip_id))
  and trip_comments.author_id = (select auth.uid())
  and exists (
    select 1 from public.trips t
    where t.id = trip_comments.trip_id
      and t.archived_at is null
      and t.deletion_started_at is null
  )
);

create policy comments_author_or_owner_update
on public.trip_comments
for update to authenticated
using (
  (select private.can_edit_trip(trip_comments.trip_id))
  and (
    trip_comments.author_id = (select auth.uid())
    or (select private.is_trip_owner(trip_comments.trip_id))
  )
  and exists (
    select 1 from public.trips t
    where t.id = trip_comments.trip_id
      and t.archived_at is null
      and t.deletion_started_at is null
  )
)
with check (
  (select private.can_edit_trip(trip_comments.trip_id))
  and (
    trip_comments.author_id = (select auth.uid())
    or (select private.is_trip_owner(trip_comments.trip_id))
  )
  and exists (
    select 1 from public.trips t
    where t.id = trip_comments.trip_id
      and t.archived_at is null
      and t.deletion_started_at is null
  )
);

create policy comments_author_or_owner_delete
on public.trip_comments
for delete to authenticated
using (
  (select private.can_edit_trip(trip_comments.trip_id))
  and (
    trip_comments.author_id = (select auth.uid())
    or (select private.is_trip_owner(trip_comments.trip_id))
  )
  and exists (
    select 1 from public.trips t
    where t.id = trip_comments.trip_id
      and t.archived_at is null
      and t.deletion_started_at is null
  )
);

drop policy if exists members_vote_self on public.poll_votes;
drop policy if exists members_change_own_vote on public.poll_votes;
drop policy if exists members_remove_own_vote on public.poll_votes;

create policy editors_vote_self
on public.poll_votes
for insert to authenticated
with check (
  poll_votes.user_id = (select auth.uid())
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
      and (select private.can_edit_trip(p.trip_id))
  )
);

create policy editors_change_own_vote
on public.poll_votes
for update to authenticated
using (
  poll_votes.user_id = (select auth.uid())
  and exists (
    select 1
    from public.polls p
    join public.trips t on t.id = p.trip_id
    where p.id = poll_votes.poll_id
      and p.is_closed = false
      and t.archived_at is null
      and t.deletion_started_at is null
      and (select private.can_edit_trip(p.trip_id))
  )
)
with check (
  poll_votes.user_id = (select auth.uid())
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
      and (select private.can_edit_trip(p.trip_id))
  )
);

create policy editors_remove_own_vote
on public.poll_votes
for delete to authenticated
using (
  poll_votes.user_id = (select auth.uid())
  and exists (
    select 1
    from public.polls p
    join public.trips t on t.id = p.trip_id
    where p.id = poll_votes.poll_id
      and p.is_closed = false
      and t.archived_at is null
      and t.deletion_started_at is null
      and (select private.can_edit_trip(p.trip_id))
  )
);

-- Supabase defaults currently grant anon broad table / sequence / function
-- privileges. RLS is the row-level layer; revoke unnecessary API grants too.
revoke all privileges on all tables in schema public from anon;
revoke all privileges on all sequences in schema public from anon;
revoke execute on all functions in schema public from anon;

-- TRUNCATE bypasses row-level security and is not required by the browser app.
revoke truncate, references, trigger
on all tables in schema public from authenticated;

-- Prevent future migrations executed as postgres from restoring these grants.
alter default privileges for role postgres in schema public
  revoke all on tables from anon;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon;
alter default privileges for role postgres in schema public
  revoke truncate, references, trigger on tables from authenticated;
alter default privileges for role supabase_admin in schema public
  revoke all on tables from anon;
alter default privileges for role supabase_admin in schema public
  revoke all on sequences from anon;
alter default privileges for role supabase_admin in schema public
  revoke execute on functions from anon;
alter default privileges for role supabase_admin in schema public
  revoke truncate, references, trigger on tables from authenticated;
