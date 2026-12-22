drop policy if exists comments_author_or_owner_update on public.trip_comments;

create policy comments_author_or_owner_update
on public.trip_comments
for update
to authenticated
using (
  author_id = (select auth.uid())
  or private.is_trip_owner(trip_comments.trip_id)
)
with check (
  (
    author_id = (select auth.uid())
    and private.is_trip_member(trip_comments.trip_id)
  )
  or private.is_trip_owner(trip_comments.trip_id)
);
