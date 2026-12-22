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
  -- Remove an earlier reminder if the scheduled item was edited or removed.
  if new.action in ('updated','removed') and new.entity_id is not null then
    if new.entity_type = 'itinerary' then
      delete from public.trip_notifications
      where trip_id = new.trip_id
        and notification_kind = 'reminder'
        and reminder_key like ('itinerary:' || new.entity_id::text || ':%');
    elsif new.entity_type = 'reservation' then
      delete from public.trip_notifications
      where trip_id = new.trip_id
        and notification_kind = 'reminder'
        and reminder_key like ('reservation:' || new.entity_id::text || ':%');
    end if;
  end if;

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


-- Trip start reminders are tied to the current start date, not trip metadata edits.
create or replace function private.clear_changed_trip_start_reminders()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  delete from public.trip_notifications
  where trip_id = new.id
    and notification_kind = 'reminder'
    and reminder_key like ('trip:' || new.id::text || ':start:%');
  return new;
end;
$function$;

revoke all on function private.clear_changed_trip_start_reminders() from public, anon, authenticated;

drop trigger if exists clear_changed_trip_start_reminders on public.trips;
create trigger clear_changed_trip_start_reminders
after update of start_date on public.trips
for each row
when (old.start_date is distinct from new.start_date)
execute function private.clear_changed_trip_start_reminders();
