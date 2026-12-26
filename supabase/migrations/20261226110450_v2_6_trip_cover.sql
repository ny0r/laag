-- Laag V2.6: trip banner chosen by the owner.
-- Null keeps the default photo; 'preset:name' is a built-in scene; anything
-- else must be a file in that trip's own cover folder (private trip-files bucket).
alter table public.trips
  add column cover text
  check (cover is null or cover ~ '^preset:[a-z]{1,20}$' or starts_with(cover, id::text || '/cover/'));

grant update (cover) on table public.trips to authenticated;
