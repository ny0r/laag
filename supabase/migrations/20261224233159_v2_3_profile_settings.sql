-- Laag V2.3: profile settings (photo, phone, home city).
-- Profiles stay readable only by the owner and people who share a trip.

alter table public.profiles
  add column phone text not null default '' check (char_length(phone) <= 30),
  add column home_city text not null default '' check (char_length(home_city) <= 80);

-- A photo is a path inside the owner's own avatar folder, never an outside URL.
alter table public.profiles
  add constraint profiles_avatar_own_folder
  check (avatar_url is null or starts_with(avatar_url, id::text || '/')) not valid;

grant insert (phone, home_city) on table public.profiles to authenticated;
grant update (display_name, avatar_url, phone, home_city, updated_at)
  on table public.profiles to authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 2097152, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 2097152,
  allowed_mime_types = array['image/jpeg'];

create policy "avatars_read_self_or_tripmates" on storage.objects
for select to authenticated
using (
  bucket_id = 'avatars'
  and case
    when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then ((storage.foldername(name))[1])::uuid = (select auth.uid())
      or (select private.shares_trip_with(((storage.foldername(name))[1])::uuid))
    else false
  end
);
create policy "avatars_insert_own" on storage.objects
for insert to authenticated
with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars_delete_own" on storage.objects
for delete to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
