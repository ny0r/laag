-- Workspace content editing, originally applied to the production database as
-- 20261222051120_workspace_content_editing. Keep this file aligned with the live schema.

drop policy if exists "options_editor_update" on public.poll_options;
create policy "options_editor_update"
on public.poll_options for update to authenticated
using (
  exists (
    select 1
    from public.polls p
    where p.id = poll_options.poll_id
      and (select private.can_edit_trip(p.trip_id))
  )
)
with check (
  exists (
    select 1
    from public.polls p
    where p.id = poll_options.poll_id
      and (select private.can_edit_trip(p.trip_id))
  )
);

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
begin
  if (select auth.uid()) is null then
    raise exception 'You must sign in to edit an expense.';
  end if;

  select e.trip_id
  into v_trip_id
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

  delete from public.expense_splits
  where expense_id = p_expense_id;

  v_total_cents := round(p_amount * 100)::bigint;

  insert into public.expense_splits (expense_id, user_id, share_amount)
  select
    p_expense_id,
    split_members.user_id,
    (
      (
        v_total_cents / split_members.member_count
        + case
            when split_members.member_number <= (v_total_cents % split_members.member_count)
            then 1
            else 0
          end
      )::numeric / 100
    )::numeric(12,2)
  from (
    select
      tm.user_id,
      row_number() over (order by tm.user_id) as member_number,
      count(*) over () as member_count
    from public.trip_members tm
    where tm.trip_id = v_trip_id
  ) as split_members;

  get diagnostics v_split_count = row_count;
  if v_split_count < 1 then
    raise exception 'This trip has no members to split the expense with.';
  end if;
end;
$function$;

revoke all on function public.update_expense_with_equal_splits(uuid, text, numeric, text, uuid, date, text) from public, anon;
grant execute on function public.update_expense_with_equal_splits(uuid, text, numeric, text, uuid, date, text) to authenticated;

create or replace function public.update_poll_with_options(
  p_poll_id uuid,
  p_question text,
  p_is_closed boolean,
  p_option_labels text[]
)
returns void
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_trip_id uuid;
  v_option_ids uuid[];
  v_existing_count integer;
  v_new_count integer;
  v_index integer;
begin
  if (select auth.uid()) is null then
    raise exception 'You must sign in to edit a poll.';
  end if;

  select p.trip_id
  into v_trip_id
  from public.polls p
  where p.id = p_poll_id
  for update;

  if v_trip_id is null then
    raise exception 'Poll was not found.';
  end if;

  if not (select private.can_edit_trip(v_trip_id)) then
    raise exception 'You do not have permission to edit this poll.';
  end if;

  if p_question is null or char_length(btrim(p_question)) not between 1 and 240 then
    raise exception 'Poll question must be between 1 and 240 characters.';
  end if;

  v_new_count := coalesce(array_length(p_option_labels, 1), 0);
  if v_new_count < 2 or v_new_count > 4 then
    raise exception 'A poll must have between two and four options.';
  end if;

  if exists (
    select 1
    from unnest(p_option_labels) as option_label
    where option_label is null
       or char_length(btrim(option_label)) not between 1 and 160
  ) then
    raise exception 'Each poll option must be between 1 and 160 characters.';
  end if;

  select coalesce(array_agg(o.id order by o.created_at, o.id), array[]::uuid[])
  into v_option_ids
  from public.poll_options o
  where o.poll_id = p_poll_id;

  v_existing_count := coalesce(array_length(v_option_ids, 1), 0);

  if v_new_count < v_existing_count and exists (
    select 1
    from public.poll_votes v
    where v.option_id = any(v_option_ids[(v_new_count + 1):v_existing_count])
  ) then
    raise exception 'An option you are removing already has votes. Keep that option or start a new poll to preserve voting history.';
  end if;

  update public.polls
  set question = btrim(p_question),
      is_closed = coalesce(p_is_closed, false)
  where id = p_poll_id;

  for v_index in 1..least(v_existing_count, v_new_count) loop
    update public.poll_options
    set label = btrim(p_option_labels[v_index])
    where id = v_option_ids[v_index]
      and poll_id = p_poll_id;
  end loop;

  if v_new_count > v_existing_count then
    insert into public.poll_options (poll_id, label)
    select p_poll_id, btrim(option_label)
    from unnest(p_option_labels[(v_existing_count + 1):v_new_count]) as option_label;
  elsif v_new_count < v_existing_count then
    delete from public.poll_options
    where poll_id = p_poll_id
      and id = any(v_option_ids[(v_new_count + 1):v_existing_count]);
  end if;
end;
$function$;

revoke all on function public.update_poll_with_options(uuid, text, boolean, text[]) from public, anon;
grant execute on function public.update_poll_with_options(uuid, text, boolean, text[]) to authenticated;
