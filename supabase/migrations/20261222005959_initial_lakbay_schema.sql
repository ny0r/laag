create extension if not exists pgcrypto;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Traveler',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  destination text not null default '',
  description text not null default '',
  start_date date,
  end_date date,
  currency_code text not null default 'PHP' check (currency_code ~ '^[A-Z]{3}$'),
  cover_url text,
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);

create table public.trip_members (
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'viewer' check (role in ('owner','editor','viewer')),
  joined_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

create table public.trip_invites (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_by uuid not null references auth.users(id),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.itinerary_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  activity_date date,
  start_time time,
  end_time time,
  location text not null default '',
  category text not null default 'activity',
  cost numeric(12,2) not null default 0 check (cost >= 0),
  notes text not null default '',
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_time is null or start_time is null or end_time > start_time)
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  amount numeric(12,2) not null check (amount > 0),
  category text not null default 'Other',
  paid_by_user_id uuid not null references auth.users(id),
  expense_date date not null default current_date,
  notes text not null default '',
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.expense_splits (
  expense_id uuid not null references public.expenses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  share_amount numeric(12,2) not null check (share_amount >= 0),
  settled boolean not null default false,
  settled_at timestamptz,
  primary key (expense_id, user_id)
);

create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  from_user_id uuid not null references auth.users(id),
  to_user_id uuid not null references auth.users(id),
  amount numeric(12,2) not null check (amount > 0),
  settled_at timestamptz,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  check (from_user_id <> to_user_id)
);

create table public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  list_name text not null default 'Before you go',
  assigned_to uuid references auth.users(id) on delete set null,
  is_done boolean not null default false,
  due_date date,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  reservation_type text not null default 'other',
  provider text not null default '',
  confirmation_code text not null default '',
  start_at timestamptz,
  end_at timestamptz,
  location text not null default '',
  amount numeric(12,2) not null default 0 check (amount >= 0),
  status text not null default 'pending' check (status in ('pending','confirmed','cancelled')),
  notes text not null default '',
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.polls (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  question text not null check (char_length(question) between 1 and 240),
  is_closed boolean not null default false,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 160),
  created_at timestamptz not null default now()
);

create table public.poll_votes (
  poll_id uuid not null references public.polls(id) on delete cascade,
  option_id uuid not null references public.poll_options(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (poll_id, user_id)
);

create table public.trip_comments (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  author_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

create index trips_owner_idx on public.trips(owner_id);
create index trip_members_user_idx on public.trip_members(user_id);
create index itinerary_trip_date_idx on public.itinerary_items(trip_id, activity_date, start_time);
create index expenses_trip_date_idx on public.expenses(trip_id, expense_date desc);
create index checklist_trip_done_idx on public.checklist_items(trip_id, is_done);
create index reservations_trip_start_idx on public.reservations(trip_id, start_at);
create index polls_trip_created_idx on public.polls(trip_id, created_at desc);
create index comments_trip_created_idx on public.trip_comments(trip_id, created_at);

create or replace function private.is_trip_member(p_trip_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.trip_members tm
    where tm.trip_id = p_trip_id and tm.user_id = (select auth.uid())
  );
$$;

create or replace function private.can_edit_trip(p_trip_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.trip_members tm
    where tm.trip_id = p_trip_id
      and tm.user_id = (select auth.uid())
      and tm.role in ('owner','editor')
  );
$$;

create or replace function private.is_trip_owner(p_trip_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.trips t
    where t.id = p_trip_id and t.owner_id = (select auth.uid())
  );
$$;

create or replace function private.shares_trip_with(p_user_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.trip_members mine
    join public.trip_members theirs on theirs.trip_id = mine.trip_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = p_user_id
  );
$$;

grant execute on function private.is_trip_member(uuid) to authenticated;
grant execute on function private.can_edit_trip(uuid) to authenticated;
grant execute on function private.is_trip_owner(uuid) to authenticated;
grant execute on function private.shares_trip_with(uuid) to authenticated;

create or replace function public.handle_new_lakbay_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles(id, display_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
             nullif(split_part(coalesce(new.email,''), '@', 1), ''),
             'Traveler')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created_lakbay
after insert on auth.users
for each row execute function public.handle_new_lakbay_user();

create or replace function private.accept_trip_invite(p_token_hash text)
returns uuid language plpgsql security definer set search_path = ''
as $$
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

  select * into invite_row
  from public.trip_invites
  where token_hash = p_token_hash
    and accepted_at is null
    and expires_at > now()
  for update;

  if not found then
    raise exception 'This invitation has expired or has already been used.';
  end if;

  insert into public.trip_members(trip_id, user_id, role)
  values (invite_row.trip_id, caller, 'editor')
  on conflict (trip_id, user_id) do nothing;

  update public.trip_invites
  set accepted_at = now()
  where id = invite_row.id;

  return invite_row.trip_id;
end;
$$;

revoke all on function private.accept_trip_invite(text) from public;
grant execute on function private.accept_trip_invite(text) to authenticated;

create or replace function public.join_trip_with_invite(p_token_hash text)
returns uuid language sql security invoker set search_path = ''
as $$
  select private.accept_trip_invite(p_token_hash);
$$;
grant execute on function public.join_trip_with_invite(text) to authenticated;

alter table public.profiles enable row level security;
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.trip_invites enable row level security;
alter table public.itinerary_items enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_splits enable row level security;
alter table public.settlements enable row level security;
alter table public.checklist_items enable row level security;
alter table public.reservations enable row level security;
alter table public.polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;
alter table public.trip_comments enable row level security;

create policy "profiles_read_self_or_tripmates" on public.profiles
for select to authenticated
using (id = (select auth.uid()) or (select private.shares_trip_with(id)));
create policy "profiles_update_self" on public.profiles
for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy "trips_member_read" on public.trips
for select to authenticated
using ((select private.is_trip_member(id)));
create policy "trips_create_owner" on public.trips
for insert to authenticated
with check (owner_id = (select auth.uid()));
create policy "trips_owner_update" on public.trips
for update to authenticated
using ((select private.is_trip_owner(id)))
with check ((select private.is_trip_owner(id)));
create policy "trips_owner_delete" on public.trips
for delete to authenticated
using ((select private.is_trip_owner(id)));

create policy "members_read_trip" on public.trip_members
for select to authenticated
using ((select private.is_trip_member(trip_id)));
create policy "owner_add_members" on public.trip_members
for insert to authenticated
with check ((select private.is_trip_owner(trip_id)) and user_id = (select auth.uid()));
create policy "owner_change_members" on public.trip_members
for update to authenticated
using ((select private.is_trip_owner(trip_id)))
with check ((select private.is_trip_owner(trip_id)));
create policy "owner_remove_members" on public.trip_members
for delete to authenticated
using ((select private.is_trip_owner(trip_id)) and role <> 'owner');

create policy "owner_manage_invites" on public.trip_invites
for select to authenticated using ((select private.is_trip_owner(trip_id)));
create policy "owner_create_invites" on public.trip_invites
for insert to authenticated with check ((select private.is_trip_owner(trip_id)) and created_by = (select auth.uid()));
create policy "owner_delete_invites" on public.trip_invites
for delete to authenticated using ((select private.is_trip_owner(trip_id)));

create policy "itinerary_member_read" on public.itinerary_items
for select to authenticated using ((select private.is_trip_member(trip_id)));
create policy "itinerary_editor_insert" on public.itinerary_items
for insert to authenticated with check ((select private.can_edit_trip(trip_id)) and created_by = (select auth.uid()));
create policy "itinerary_editor_update" on public.itinerary_items
for update to authenticated using ((select private.can_edit_trip(trip_id))) with check ((select private.can_edit_trip(trip_id)));
create policy "itinerary_editor_delete" on public.itinerary_items
for delete to authenticated using ((select private.can_edit_trip(trip_id)));

create policy "expenses_member_read" on public.expenses
for select to authenticated using ((select private.is_trip_member(trip_id)));
create policy "expenses_editor_insert" on public.expenses
for insert to authenticated with check ((select private.can_edit_trip(trip_id)) and created_by = (select auth.uid()));
create policy "expenses_editor_update" on public.expenses
for update to authenticated using ((select private.can_edit_trip(trip_id))) with check ((select private.can_edit_trip(trip_id)));
create policy "expenses_editor_delete" on public.expenses
for delete to authenticated using ((select private.can_edit_trip(trip_id)));

create policy "splits_member_read" on public.expense_splits
for select to authenticated
using (exists (select 1 from public.expenses e where e.id = expense_id and (select private.is_trip_member(e.trip_id))));
create policy "splits_editor_insert" on public.expense_splits
for insert to authenticated
with check (exists (select 1 from public.expenses e where e.id = expense_id and (select private.can_edit_trip(e.trip_id))));
create policy "splits_editor_update" on public.expense_splits
for update to authenticated
using (exists (select 1 from public.expenses e where e.id = expense_id and (select private.can_edit_trip(e.trip_id))))
with check (exists (select 1 from public.expenses e where e.id = expense_id and (select private.can_edit_trip(e.trip_id))));
create policy "splits_editor_delete" on public.expense_splits
for delete to authenticated
using (exists (select 1 from public.expenses e where e.id = expense_id and (select private.can_edit_trip(e.trip_id))));

create policy "settlements_member_read" on public.settlements
for select to authenticated using ((select private.is_trip_member(trip_id)));
create policy "settlements_editor_insert" on public.settlements
for insert to authenticated with check ((select private.can_edit_trip(trip_id)) and created_by = (select auth.uid()));
create policy "settlements_editor_update" on public.settlements
for update to authenticated using ((select private.can_edit_trip(trip_id))) with check ((select private.can_edit_trip(trip_id)));
create policy "settlements_editor_delete" on public.settlements
for delete to authenticated using ((select private.can_edit_trip(trip_id)));

create policy "checklist_member_read" on public.checklist_items
for select to authenticated using ((select private.is_trip_member(trip_id)));
create policy "checklist_editor_insert" on public.checklist_items
for insert to authenticated with check ((select private.can_edit_trip(trip_id)) and created_by = (select auth.uid()));
create policy "checklist_editor_update" on public.checklist_items
for update to authenticated using ((select private.can_edit_trip(trip_id))) with check ((select private.can_edit_trip(trip_id)));
create policy "checklist_editor_delete" on public.checklist_items
for delete to authenticated using ((select private.can_edit_trip(trip_id)));

create policy "reservations_member_read" on public.reservations
for select to authenticated using ((select private.is_trip_member(trip_id)));
create policy "reservations_editor_insert" on public.reservations
for insert to authenticated with check ((select private.can_edit_trip(trip_id)) and created_by = (select auth.uid()));
create policy "reservations_editor_update" on public.reservations
for update to authenticated using ((select private.can_edit_trip(trip_id))) with check ((select private.can_edit_trip(trip_id)));
create policy "reservations_editor_delete" on public.reservations
for delete to authenticated using ((select private.can_edit_trip(trip_id)));

create policy "polls_member_read" on public.polls
for select to authenticated using ((select private.is_trip_member(trip_id)));
create policy "polls_editor_insert" on public.polls
for insert to authenticated with check ((select private.can_edit_trip(trip_id)) and created_by = (select auth.uid()));
create policy "polls_editor_update" on public.polls
for update to authenticated using ((select private.can_edit_trip(trip_id))) with check ((select private.can_edit_trip(trip_id)));
create policy "polls_editor_delete" on public.polls
for delete to authenticated using ((select private.can_edit_trip(trip_id)));

create policy "options_member_read" on public.poll_options
for select to authenticated
using (exists (select 1 from public.polls p where p.id = poll_id and (select private.is_trip_member(p.trip_id))));
create policy "options_editor_insert" on public.poll_options
for insert to authenticated
with check (exists (select 1 from public.polls p where p.id = poll_id and (select private.can_edit_trip(p.trip_id))));
create policy "options_editor_delete" on public.poll_options
for delete to authenticated
using (exists (select 1 from public.polls p where p.id = poll_id and (select private.can_edit_trip(p.trip_id))));

create policy "votes_member_read" on public.poll_votes
for select to authenticated
using (exists (select 1 from public.polls p where p.id = poll_id and (select private.is_trip_member(p.trip_id))));
create policy "members_vote_self" on public.poll_votes
for insert to authenticated
with check (user_id = (select auth.uid()) and exists (
  select 1 from public.polls p
  join public.poll_options o on o.poll_id = p.id
  where p.id = poll_id and o.id = option_id
    and p.is_closed = false and (select private.is_trip_member(p.trip_id))
));
create policy "members_change_own_vote" on public.poll_votes
for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()) and exists (
  select 1 from public.polls p
  join public.poll_options o on o.poll_id = p.id
  where p.id = poll_id and o.id = option_id
    and p.is_closed = false and (select private.is_trip_member(p.trip_id))
));
create policy "members_remove_own_vote" on public.poll_votes
for delete to authenticated using (user_id = (select auth.uid()));

create policy "comments_member_read" on public.trip_comments
for select to authenticated using ((select private.is_trip_member(trip_id)));
create policy "comments_member_add" on public.trip_comments
for insert to authenticated with check ((select private.is_trip_member(trip_id)) and author_id = (select auth.uid()));
create policy "comments_author_or_owner_update" on public.trip_comments
for update to authenticated
using (author_id = (select auth.uid()) or (select private.is_trip_owner(trip_id)))
with check (author_id = (select auth.uid()) or (select private.is_trip_owner(trip_id)));
create policy "comments_author_or_owner_delete" on public.trip_comments
for delete to authenticated
using (author_id = (select auth.uid()) or (select private.is_trip_owner(trip_id)));

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('trip-files', 'trip-files', false, 15728640, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 15728640,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','application/pdf'];

create policy "trip_files_member_read" on storage.objects
for select to authenticated
using (
  bucket_id = 'trip-files'
  and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and (select private.is_trip_member(((storage.foldername(name))[1])::uuid))
);
create policy "trip_files_editor_upload" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'trip-files'
  and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and (select private.can_edit_trip(((storage.foldername(name))[1])::uuid))
);
create policy "trip_files_editor_delete" on storage.objects
for delete to authenticated
using (
  bucket_id = 'trip-files'
  and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and (select private.can_edit_trip(((storage.foldername(name))[1])::uuid))
);

do $$
declare
  t text;
begin
  foreach t in array array['trips','trip_members','itinerary_items','expenses','checklist_items','reservations','polls','poll_votes','trip_comments'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
