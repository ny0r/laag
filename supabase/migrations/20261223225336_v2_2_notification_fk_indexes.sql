-- Laag V2.2: cover remaining foreign-key lookup paths.
-- These indexes support FK checks on delete/update and common notification
-- membership/event lookup paths. Existing indexes are retained; no data changes.

create index if not exists trip_notifications_activity_event_id_idx
  on public.trip_notifications (activity_event_id);

create index if not exists trip_notifications_trip_recipient_idx
  on public.trip_notifications (trip_id, recipient_id);

create index if not exists trips_archived_by_idx
  on public.trips (archived_by);
