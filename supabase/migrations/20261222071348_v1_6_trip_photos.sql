-- Laag V1.6: private photo metadata for the existing trip-files bucket.
-- Objects are stored under {trip_id}/photos/ and inherit the bucket's
-- existing private Storage policies (member read, editor upload/delete).

create table public.trip_photos (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  uploaded_by uuid references auth.users(id) on delete set null,
  storage_path text not null unique,
  caption text not null default '',
  created_at timestamptz not null default now(),
  constraint trip_photos_caption_length
    check (char_length(caption) <= 500),
  constraint trip_photos_path_trip_folder
    check (storage_path like (trip_id::text || '/photos/%'))
);

create index trip_photos_trip_created_idx
  on public.trip_photos (trip_id, created_at desc);
create index trip_photos_uploaded_by_idx
  on public.trip_photos (uploaded_by);

alter table public.trip_photos enable row level security;

revoke all on public.trip_photos from public, anon, authenticated;
grant select, delete on public.trip_photos to authenticated;
grant insert (trip_id, uploaded_by, storage_path, caption)
  on public.trip_photos to authenticated;
grant update (caption) on public.trip_photos to authenticated;

create policy trip_photos_member_read
on public.trip_photos
for select to authenticated
using ((select private.is_trip_member(trip_id)));

create policy trip_photos_editor_insert
on public.trip_photos
for insert to authenticated
with check (
  (select private.can_edit_trip(trip_id))
  and uploaded_by = (select auth.uid())
  and storage_path like (trip_id::text || '/photos/%')
);

create policy trip_photos_editor_update_caption
on public.trip_photos
for update to authenticated
using ((select private.can_edit_trip(trip_id)))
with check ((select private.can_edit_trip(trip_id)));

create policy trip_photos_editor_delete
on public.trip_photos
for delete to authenticated
using ((select private.can_edit_trip(trip_id)));
