create table if not exists public.activity_events (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  actor_name text not null default 'Trip member',
  action text not null check (action in ('created','updated','removed')),
  entity_type text not null check (entity_type in ('trip','itinerary','expense','checklist','reservation','poll','repayment','comment')),
  entity_id uuid,
  summary text not null,
  created_at timestamptz not null default now()
);

create index if not exists activity_events_trip_created_idx
  on public.activity_events (trip_id, created_at desc);
create index if not exists activity_events_actor_idx
  on public.activity_events (actor_id);

alter table public.activity_events enable row level security;
revoke all on public.activity_events from public, anon, authenticated;
grant select on public.activity_events to authenticated;

drop policy if exists activity_events_member_read on public.activity_events;
create policy activity_events_member_read
on public.activity_events for select to authenticated
using ((select private.is_trip_member(trip_id)));

create or replace function private.capture_workspace_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor_id uuid := (select auth.uid());
  v_trip_id uuid;
  v_entity_id uuid;
  v_action text;
  v_entity_type text;
  v_actor_name text;
  v_summary text;
  v_row jsonb;
begin
  if v_actor_id is null then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  if tg_op = 'DELETE' then
    v_row := to_jsonb(old);
    v_action := 'removed';
  else
    v_row := to_jsonb(new);
    v_action := case when tg_op = 'INSERT' then 'created' else 'updated' end;
  end if;

  if tg_table_name = 'trips' then
    v_trip_id := (v_row ->> 'id')::uuid;
  else
    v_trip_id := (v_row ->> 'trip_id')::uuid;
  end if;
  v_entity_id := (v_row ->> 'id')::uuid;

  if v_trip_id is null or not (select private.is_trip_member(v_trip_id)) then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  v_entity_type := case tg_table_name
    when 'trips' then 'trip'
    when 'itinerary_items' then 'itinerary'
    when 'expenses' then 'expense'
    when 'checklist_items' then 'checklist'
    when 'reservations' then 'reservation'
    when 'polls' then 'poll'
    when 'settlements' then 'repayment'
    when 'trip_comments' then 'comment'
    else null
  end;

  if v_entity_type is null then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  v_summary := case
    when tg_table_name = 'trips' then 'Updated trip details'
    when tg_table_name = 'itinerary_items' then initcap(v_action) || ' an itinerary activity'
    when tg_table_name = 'expenses' then initcap(v_action) || ' a shared expense'
    when tg_table_name = 'checklist_items' then initcap(v_action) || ' a checklist item'
    when tg_table_name = 'reservations' then initcap(v_action) || ' a reservation'
    when tg_table_name = 'polls' then initcap(v_action) || ' a group poll'
    when tg_table_name = 'settlements' then initcap(v_action) || ' a repayment'
    when tg_table_name = 'trip_comments' then initcap(v_action) || ' a trip note'
    else 'Updated the trip workspace'
  end;

  select coalesce(nullif(btrim(p.display_name), ''), 'Trip member')
  into v_actor_name
  from public.profiles p
  where p.id = v_actor_id;

  insert into public.activity_events (
    trip_id, actor_id, actor_name, action, entity_type, entity_id, summary
  ) values (
    v_trip_id, v_actor_id, coalesce(v_actor_name, 'Trip member'),
    v_action, v_entity_type, v_entity_id, v_summary
  );

  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$function$;

revoke all on function private.capture_workspace_activity() from public, anon, authenticated;

drop trigger if exists audit_trip_update on public.trips;
create trigger audit_trip_update after update on public.trips
for each row execute function private.capture_workspace_activity();

drop trigger if exists audit_itinerary_activity on public.itinerary_items;
create trigger audit_itinerary_activity after insert or update or delete on public.itinerary_items
for each row execute function private.capture_workspace_activity();

drop trigger if exists audit_expense_activity on public.expenses;
create trigger audit_expense_activity after insert or update or delete on public.expenses
for each row execute function private.capture_workspace_activity();

drop trigger if exists audit_checklist_activity on public.checklist_items;
create trigger audit_checklist_activity after insert or update or delete on public.checklist_items
for each row execute function private.capture_workspace_activity();

drop trigger if exists audit_reservation_activity on public.reservations;
create trigger audit_reservation_activity after insert or update or delete on public.reservations
for each row execute function private.capture_workspace_activity();

drop trigger if exists audit_poll_activity on public.polls;
create trigger audit_poll_activity after insert or update or delete on public.polls
for each row execute function private.capture_workspace_activity();

drop trigger if exists audit_settlement_activity on public.settlements;
create trigger audit_settlement_activity after insert or update or delete on public.settlements
for each row execute function private.capture_workspace_activity();

drop trigger if exists audit_comment_activity on public.trip_comments;
create trigger audit_comment_activity after insert or update or delete on public.trip_comments
for each row execute function private.capture_workspace_activity();
