-- Use a single statement snapshot for member count and split distribution.
-- This keeps total shares exact even if invitations or membership changes happen concurrently.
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
  v_total_cents bigint;
  v_split_count integer;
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

  insert into public.expenses (
    trip_id, title, amount, category, paid_by_user_id,
    expense_date, notes, created_by
  ) values (
    p_trip_id, btrim(p_title), p_amount, coalesce(nullif(btrim(p_category), ''), 'Other'),
    p_paid_by_user_id, coalesce(p_expense_date, current_date),
    coalesce(p_notes, ''), (select auth.uid())
  )
  returning id into v_expense_id;

  v_total_cents := round(p_amount * 100)::bigint;

  insert into public.expense_splits (expense_id, user_id, share_amount)
  select
    v_expense_id,
    split_members.user_id,
    ((v_total_cents / split_members.member_count
      + case when split_members.member_number <= (v_total_cents % split_members.member_count) then 1 else 0 end
    )::numeric / 100)::numeric(12,2)
  from (
    select
      tm.user_id,
      row_number() over (order by tm.user_id) as member_number,
      count(*) over () as member_count
    from public.trip_members tm
    where tm.trip_id = p_trip_id
  ) as split_members;

  get diagnostics v_split_count = row_count;
  if v_split_count < 1 then
    raise exception 'This trip has no members to split the expense with.';
  end if;

  return v_expense_id;
end;
$function$;

revoke all on function public.create_expense_with_equal_splits(uuid, text, numeric, text, uuid, date, text) from public, anon;
grant execute on function public.create_expense_with_equal_splits(uuid, text, numeric, text, uuid, date, text) to authenticated;
