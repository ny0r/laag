-- Editing an expense keeps its original participants.
create or replace function public.update_expense_with_equal_splits(
  p_expense_id uuid,
  p_title text,
  p_amount numeric,
  p_category text,
  p_paid_by_user_id uuid,
  p_expense_date date,
  p_notes text
)
returns void
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_trip_id uuid;
  v_total_cents bigint;
  v_split_count integer;
  v_old_amount numeric;
begin
  if (select auth.uid()) is null then
    raise exception 'You must sign in to edit an expense.';
  end if;

  select e.trip_id, e.amount
  into v_trip_id, v_old_amount
  from public.expenses e
  where e.id = p_expense_id
  for update;

  if v_trip_id is null then
    raise exception 'Expense was not found.';
  end if;

  if not (select private.can_edit_trip(v_trip_id)) then
    raise exception 'You do not have permission to edit this expense.';
  end if;

  if p_title is null or char_length(btrim(p_title)) not between 1 and 160 then
    raise exception 'Expense title must be between 1 and 160 characters.';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Expense amount must be greater than zero.';
  end if;

  if p_paid_by_user_id is null or not exists (
    select 1
    from public.trip_members tm
    where tm.trip_id = v_trip_id
      and tm.user_id = p_paid_by_user_id
  ) then
    raise exception 'The payer must be a member of this trip.';
  end if;

  if exists (
    select 1
    from public.expense_splits s
    where s.expense_id = p_expense_id
      and s.settled
  ) then
    raise exception 'This expense has settled shares and cannot be edited. Record a correction as a new expense instead.';
  end if;

  update public.expenses
  set title = btrim(p_title),
      amount = p_amount,
      category = coalesce(nullif(btrim(p_category), ''), 'Other'),
      paid_by_user_id = p_paid_by_user_id,
      expense_date = coalesce(p_expense_date, current_date),
      notes = coalesce(p_notes, '')
  where id = p_expense_id;

  -- Shares only change when the amount does.
  if round(p_amount, 2) = v_old_amount then
    return;
  end if;

  if exists (
    select 1
    from public.expense_splits es
    where es.expense_id = p_expense_id
      and not exists (
        select 1 from public.trip_members tm
        where tm.trip_id = v_trip_id and tm.user_id = es.user_id
      )
  ) then
    raise exception 'Someone in this split has left the trip, so the amount cannot be changed. Record a correction as a new expense instead.';
  end if;

  v_total_cents := round(p_amount * 100)::bigint;

  -- Re-divide among the people already in this expense, never later joiners.
  update public.expense_splits s
  set share_amount = (
    (v_total_cents / p.member_count
      + case when p.member_number <= (v_total_cents % p.member_count) then 1 else 0 end
    )::numeric / 100
  )::numeric(12,2)
  from (
    select
      es.user_id,
      row_number() over (order by es.user_id) as member_number,
      count(*) over () as member_count
    from public.expense_splits es
    where es.expense_id = p_expense_id
  ) as p
  where s.expense_id = p_expense_id
    and s.user_id = p.user_id;

  get diagnostics v_split_count = row_count;
  if v_split_count < 1 then
    raise exception 'This expense has no split to update. Record it again as a new expense.';
  end if;
end;
$function$;

revoke all on function public.update_expense_with_equal_splits(uuid, text, numeric, text, uuid, date, text) from public, anon;
grant execute on function public.update_expense_with_equal_splits(uuid, text, numeric, text, uuid, date, text) to authenticated;
