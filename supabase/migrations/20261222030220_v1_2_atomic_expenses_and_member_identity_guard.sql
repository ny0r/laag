-- Laag V1.2: atomic expense creation and immutable trip-member identity.
-- SECURITY INVOKER preserves the caller's RLS checks for both expense tables.

create or replace function public.create_expense_with_equal_splits(
  p_trip_id uuid,
  p_title text,
  p_amount numeric(12,2),
  p_category text,
  p_paid_by_user_id uuid,
  p_expense_date date,
  p_notes text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_expense_id uuid;
  v_member_count bigint;
  v_total_cents bigint;
  v_base_cents bigint;
  v_remainder_cents bigint;
begin
  if (select auth.uid()) is null then
    raise exception 'You must sign in to record an expense.';
  end if;

  if p_trip_id is null
    or p_title is null
    or char_length(btrim(p_title)) not between 1 and 160
    or p_amount is null
    or p_amount <= 0
    or p_paid_by_user_id is null then
    raise exception 'Please provide a valid expense title, amount and payer.';
  end if;

  if not (select private.can_edit_trip(p_trip_id)) then
    raise exception 'You do not have permission to add expenses to this trip.';
  end if;

  if not exists (
    select 1
    from public.trip_members tm
    where tm.trip_id = p_trip_id
      and tm.user_id = p_paid_by_user_id
  ) then
    raise exception 'The payer must be a member of this trip.';
  end if;

  select count(*) into v_member_count
  from public.trip_members tm
  where tm.trip_id = p_trip_id;

  if v_member_count < 1 then
    raise exception 'This trip has no members to split the expense with.';
  end if;

  v_total_cents := round(p_amount * 100)::bigint;
  v_base_cents := v_total_cents / v_member_count;
  v_remainder_cents := v_total_cents % v_member_count;

  insert into public.expenses (
    trip_id, title, amount, category, paid_by_user_id,
    expense_date, notes, created_by
  ) values (
    p_trip_id, btrim(p_title), p_amount, coalesce(nullif(btrim(p_category), ''), 'Other'),
    p_paid_by_user_id, coalesce(p_expense_date, current_date),
    coalesce(p_notes, ''), (select auth.uid())
  )
  returning id into v_expense_id;

  insert into public.expense_splits (expense_id, user_id, share_amount)
  select
    v_expense_id,
    split_members.user_id,
    ((v_base_cents + case when split_members.member_number <= v_remainder_cents then 1 else 0 end)::numeric / 100)::numeric(12,2)
  from (
    select
      tm.user_id,
      row_number() over (order by tm.user_id) as member_number
    from public.trip_members tm
    where tm.trip_id = p_trip_id
  ) as split_members;

  return v_expense_id;
end;
$function$;

revoke all on function public.create_expense_with_equal_splits(uuid, text, numeric, text, uuid, date, text) from public, anon;
grant execute on function public.create_expense_with_equal_splits(uuid, text, numeric, text, uuid, date, text) to authenticated;

create or replace function private.guard_trip_member_roles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  trip_owner uuid;
begin
  if tg_op = 'DELETE' then
    select t.owner_id into trip_owner
    from public.trips t
    where t.id = old.trip_id;

    if trip_owner is not null and old.user_id = trip_owner then
      raise exception 'The trip owner membership cannot be removed.';
    end if;
    return old;
  end if;

  select t.owner_id into trip_owner
  from public.trips t
  where t.id = new.trip_id;

  if trip_owner is null then
    raise exception 'Trip does not exist.';
  end if;

  if tg_op = 'UPDATE' and new.trip_id is distinct from old.trip_id then
    raise exception 'A trip membership cannot be moved to another trip.';
  end if;

  if tg_op = 'UPDATE' and new.user_id is distinct from old.user_id then
    raise exception 'A trip member identity cannot be changed. Remove and invite the new member instead.';
  end if;

  if new.user_id = trip_owner then
    new.role := 'owner';
  elsif new.role = 'owner' then
    raise exception 'Only the trip creator can hold the owner role.';
  end if;

  return new;
end;
$function$;
