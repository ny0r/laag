-- Laag V1.5: per-member in-app notifications and opt-in reminder inbox.
-- Notifications are tied to trip membership so a removed member loses access
-- and their notification rows are deleted automatically.

create table public.notification_preferences (
  trip_id uuid not null,
  user_id uuid not null,
  muted boolean not null default false,
  plans boolean not null default true,
  reservations boolean not null default true,
  expenses boolean not null default true,
  checklists boolean not null default true,
  polls boolean not null default true,
  comments boolean not null default true,
  repayments boolean not null default true,
  reminders boolean not null default true,
  reminder_days_before smallint not null default 1
    check (reminder_days_before between 0 and 14),
  updated_at timestamptz not null default now(),
  primary key (trip_id, user_id),
  constraint notification_preferences_member_fk
    foreign key (trip_id, user_id)
    references public.trip_members (trip_id, user_id)
    on delete cascade
);

create table public.trip_notifications (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null,
  recipient_id uuid not null,
  notification_kind text not null
    check (notification_kind in ('activity', 'reminder')),
  category text not null
    check (category in ('plans', 'reservations', 'expenses', 'checklists', 'polls', 'comments', 'repayments', 'reminders')),
  activity_event_id uuid references public.activity_events(id) on delete cascade,
  reminder_key text,
  title text not null check (char_length(title) between 1 and 180),
  body text not null check (char_length(body) between 1 and 500),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint trip_notifications_member_fk
    foreign key (trip_id, recipient_id)
    references public.trip_members (trip_id, user_id)
    on delete cascade,
  constraint trip_notifications_source_check check (
    (notification_kind = 'activity' and activity_event_id is not null and reminder_key is null)
    or
    (notification_kind = 'reminder' and activity_event_id is null and reminder_key is not null)
  ),
  constraint trip_notifications_recipient_event_key
    unique (recipient_id, activity_event_id),
  constraint trip_notifications_recipient_reminder_key
    unique (recipient_id, reminder_key)
);

create index trip_notifications_recipient_created_idx
  on public.trip_notifications (recipient_id, created_at desc);
create index trip_notifications_recipient_unread_idx
  on public.trip_notifications (recipient_id, created_at desc)
  where read_at is null;
create index notification_preferences_user_idx
  on public.notification_preferences (user_id, trip_id);

alter table public.notification_preferences enable row level security;
alter table public.trip_notifications enable row level security;

revoke all on public.notification_preferences from public, anon, authenticated;
revoke all on public.trip_notifications from public, anon, authenticated;

grant select, insert, delete on public.notification_preferences to authenticated;
grant update (
  muted, plans, reservations, expenses, checklists, polls, comments,
  repayments, reminders, reminder_days_before, updated_at
) on public.notification_preferences to authenticated;

grant select on public.trip_notifications to authenticated;
grant update (read_at) on public.trip_notifications to authenticated;
grant insert (
  trip_id, recipient_id, notification_kind, category, reminder_key, title, body
) on public.trip_notifications to authenticated;

create policy notification_preferences_select_own
on public.notification_preferences
for select to authenticated
using (
  user_id = (select auth.uid())
  and (select private.is_trip_member(trip_id))
);

create policy notification_preferences_insert_own
on public.notification_preferences
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (select private.is_trip_member(trip_id))
);

create policy notification_preferences_update_own
on public.notification_preferences
for update to authenticated
using (
  user_id = (select auth.uid())
  and (select private.is_trip_member(trip_id))
)
with check (
  user_id = (select auth.uid())
  and (select private.is_trip_member(trip_id))
);

create policy notification_preferences_delete_own
on public.notification_preferences
for delete to authenticated
using (
  user_id = (select auth.uid())
  and (select private.is_trip_member(trip_id))
);

create policy trip_notifications_select_recipient
on public.trip_notifications
for select to authenticated
using (
  recipient_id = (select auth.uid())
  and (select private.is_trip_member(trip_id))
);

create policy trip_notifications_update_read_state
on public.trip_notifications
for update to authenticated
using (
  recipient_id = (select auth.uid())
  and (select private.is_trip_member(trip_id))
)
with check (
  recipient_id = (select auth.uid())
  and (select private.is_trip_member(trip_id))
);

-- Clients can create only their own reminder rows. Activity notifications are
-- generated exclusively by the private trigger function below.
create policy trip_notifications_insert_own_reminder
on public.trip_notifications
for insert to authenticated
with check (
  recipient_id = (select auth.uid())
  and notification_kind = 'reminder'
  and category = 'reminders'
  and activity_event_id is null
  and reminder_key is not null
  and (select private.is_trip_member(trip_id))
);

create or replace function private.deliver_trip_activity_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_category text;
  v_label text;
  v_title text;
begin
  v_category := case new.entity_type
    when 'trip' then 'plans'
    when 'itinerary' then 'plans'
    when 'reservation' then 'reservations'
    when 'expense' then 'expenses'
    when 'checklist' then 'checklists'
    when 'poll' then 'polls'
    when 'comment' then 'comments'
    when 'repayment' then 'repayments'
    else null
  end;

  if v_category is null then
    return new;
  end if;

  v_label := case new.entity_type
    when 'trip' then 'trip details'
    when 'itinerary' then 'the itinerary'
    when 'reservation' then 'a reservation'
    when 'expense' then 'a shared expense'
    when 'checklist' then 'a checklist item'
    when 'poll' then 'a group poll'
    when 'comment' then 'a trip note'
    when 'repayment' then 'a repayment'
    else 'the trip workspace'
  end;

  v_title := coalesce(nullif(btrim(new.actor_name), ''), 'A trip member')
    || case new.action
      when 'created' then ' added ' || v_label
      when 'updated' then ' updated ' || v_label
      when 'removed' then ' removed ' || v_label
      else ' changed ' || v_label
    end;

  insert into public.trip_notifications (
    trip_id, recipient_id, notification_kind, category,
    activity_event_id, title, body
  )
  select
    new.trip_id,
    member.user_id,
    'activity',
    v_category,
    new.id,
    v_title,
    new.summary
  from public.trip_members as member
  left join public.notification_preferences as preference
    on preference.trip_id = member.trip_id
   and preference.user_id = member.user_id
  where member.trip_id = new.trip_id
    and member.user_id is distinct from new.actor_id
    and coalesce(preference.muted, false) = false
    and case v_category
      when 'plans' then coalesce(preference.plans, true)
      when 'reservations' then coalesce(preference.reservations, true)
      when 'expenses' then coalesce(preference.expenses, true)
      when 'checklists' then coalesce(preference.checklists, true)
      when 'polls' then coalesce(preference.polls, true)
      when 'comments' then coalesce(preference.comments, true)
      when 'repayments' then coalesce(preference.repayments, true)
      else false
    end
  on conflict (recipient_id, activity_event_id) do nothing;

  return new;
end;
$function$;

revoke all on function private.deliver_trip_activity_notification() from public, anon, authenticated;

create trigger deliver_trip_activity_notification
after insert on public.activity_events
for each row execute function private.deliver_trip_activity_notification();

do $publication$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'trip_notifications'
  ) then
    alter publication supabase_realtime add table public.trip_notifications;
  end if;
end;
$publication$;
