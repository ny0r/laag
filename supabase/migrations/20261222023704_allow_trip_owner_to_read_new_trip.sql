-- Let a trip owner read the trip row immediately after creating it.
-- The owner membership row is inserted by the client immediately after the trip,
-- but PostgREST's INSERT ... RETURNING needs SELECT visibility before that insert.
drop policy if exists trips_member_read on public.trips;

create policy trips_member_read
on public.trips
for select
to authenticated
using (
  owner_id = (select auth.uid())
  or (select private.is_trip_member(trips.id))
);
