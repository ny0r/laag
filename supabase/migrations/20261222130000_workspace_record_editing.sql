-- Workspace editing: keep expense allocations and poll votes consistent during edits.
-- These RPCs are SECURITY INVOKER so normal table grants and RLS remain authoritative.

create or replace function public.update_expense_with_equal_splits(
  p_expense_id uuid,
  p_trip_id uuid,
  p_title text,
  p_amount numeric(12,2),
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
  v_split_count integer;
begin
  if (select auth.uid()) is null then
    raise exception 'You must sign in to edit an expense.';
  end if;

  if p_expense_id is null
    or p_trip_id is null
    or p_title is null
    or char_length(btrim(p_title)) not between 1 and 160
    or p_amount is null
    or p_amount <= 0
    or p_paid_by_user_id is null then
    raise exception 'Please provide a valid expense title, amount and payer.';
  end if;

  if not (select private.can_edit_trip(p_trip_id)) then
    raise exception 'You do not have permission to edit expenses for this trip.';
  end if;

  if not exists (
    select 1
    from public.trip_members tm
    where tm.trip_id = p_trip_id
      and tm.user_id = p_paid_by_user_id
  ) then
    raise exception 'The payer must be a member of this trip.';
  end if;

  update public.expenses
  set title = btrim(p_title),
      amount = p_amount,
      category = coalesce(nullif(btrim(p_category), ''), 'Other'),
      paid_by_user_id = p_paid_by_user_id,
      expense_date = coalesce(p_expense_date, current_date),
      notes = coalesce(p_notes, '')
  where id = p_expense_id
    and trip_id = p_trip_id;

  if not found then
    raise exception 'Expense not found in this trip.';
  end if;

  delete from public.expense_splits
  where expense_id = p_expense_id;

  v_split_count := 0;

  insert into public.expense_splits (expense_id, user_id, share_amount)
  select
    p_expense_id,
    split_members.user_id,
    ((round(p_amount * 100)::bigint / split_members.member_count
      + case
          when split_members.member_number <= (round(p_amount * 100)::bigint % split_members.member_count)
          then 1 else 0
        end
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
end;
$function$;

revoke all on function public.update_expense_with_equal_splits(uuid, uuid, text, numeric, text, uuid, date, text) from public, anon;
grant execute on function public.update_expense_with_equal_splits(uuid, uuid, text, numeric, text, uuid, date, text) to authenticated;

drop policy if exists "options_editor_update" on public.poll_options;
create policy "options_editor_update"
on public.poll_options for update to authenticated
using (
  exists (
    select 1 from public.polls p
    where p.id = poll_options.poll_id
      and (select private.can_edit_trip(p.trip_id))
  )
)
with check (
  exists (
    select 1 from public.polls p
    where p.id = poll_options.poll_id
      and (select private.can_edit_trip(p.trip_id))
  )
);

create or replace function public.update_poll_with_options(
  p_poll_id uuid,
  p_trip_id uuid,
  p_question text,
  p_option_labels text[]
)
returns void
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_option_count integer;
  v_option_labels_count integer;
begin
  if (select auth.uid()) is null then
    raise exception 'You must sign in to edit a poll.';
  end if;

  if p_poll_id is null
    or p_trip_id is null
    or p_question is null
    or char_length(btrim(p_question)) not between 1 and 240
    or p_option_labels is null
    or cardinality(p_option_labels) not between 2 and 4
    or exists (
      select 1
      from unnest(p_option_labels) as supplied(label)
      where nullif(btrim(supplied.label), '') is null
    )
    or exists (
      select 1
      from unnest(p_option_labels) as supplied(label)
      group by lower(btrim(supplied.label))
      having count(*) > 1
    ) then
    raise exception 'Provide a question and between two and four distinct poll options.';
  end if;

  if not (select private.can_edit_trip(p_trip_id)) then
    raise exception 'You do not have permission to edit polls for this trip.';
  end if;

  update public.polls
  set question = btrim(p_question)
  where id = p_poll_id
    and trip_id = p_trip_id;

  if not found then
    raise exception 'Poll not found in this trip.';
  end if;

  select count(*) into v_option_count
  from public.poll_options
  where poll_id = p_poll_id;

  v_option_labels_count := cardinality(p_option_labels);

  if v_option_count > v_option_labels_count and exists (
    select 1
    from (
      select
        po.id,
        row_number() over (order by po.created_at, po.id) as position
      from public.poll_options po
      where po.poll_id = p_poll_id
    ) as ordered_options
    join public.poll_votes pv on pv.option_id = ordered_options.id
    where ordered_options.position > v_option_labels_count
  ) then
    raise exception 'An option with votes cannot be removed. Rename it or ask the crew to vote again first.';
  end if;

  if v_option_count > v_option_labels_count then
    delete from public.poll_options po
    using (
      select
        po_inner.id,
        row_number() over (order by po_inner.created_at, po_inner.id) as position
      from public.poll_options po_inner
      where po_inner.poll_id = p_poll_id
    ) as ordered_options
    where po.id = ordered_options.id
      and ordered_options.position > v_option_labels_count;
  end if;

  with ordered_options as (
    select
      po.id,
      row_number() over (order by po.created_at, po.id) as position
    from public.poll_options po
    where po.poll_id = p_poll_id
  ),
  supplied_options as (
    select btrim(supplied.label) as label, supplied.ordinality as position
    from unnest(p_option_labels) with ordinality as supplied(label, ordinality)
  )
  update public.poll_options po
  set label = supplied_options.label
  from ordered_options
  join supplied_options using (position)
  where po.id = ordered_options.id;

  insert into public.poll_options (poll_id, label)
  select p_poll_id, btrim(supplied.label)
  from unnest(p_option_labels) with ordinality as supplied(label, ordinality)
  where supplied.ordinality > v_option_count;
end;
$function$;

revoke all on function public.update_poll_with_options(uuid, uuid, text, text[]) from public, anon;
grant execute on function public.update_poll_with_options(uuid, uuid, text, text[]) to authenticated;
