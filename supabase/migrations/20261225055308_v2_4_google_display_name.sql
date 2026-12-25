-- Laag V2.4: use the Google account name for new Google sign-ins.
create or replace function public.handle_new_lakbay_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles(id, display_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
             left(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 60),
             nullif(split_part(coalesce(new.email,''), '@', 1), ''),
             'Traveler')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
