-- Tighten row-level checks so related records cannot point outside their trip.
drop policy if exists "members_vote_self" on public.poll_votes;
create policy "members_vote_self"
on public.poll_votes for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.polls p
    join public.poll_options o on o.poll_id = p.id
    where p.id = poll_votes.poll_id
      and o.id = poll_votes.option_id
      and p.is_closed = false
      and (select private.is_trip_member(p.trip_id))
  )
);

drop policy if exists "members_change_own_vote" on public.poll_votes;
create policy "members_change_own_vote"
on public.poll_votes for update to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.polls p
    join public.poll_options o on o.poll_id = p.id
    where p.id = poll_votes.poll_id
      and o.id = poll_votes.option_id
      and p.is_closed = false
      and (select private.is_trip_member(p.trip_id))
  )
);

drop policy if exists "expenses_editor_insert" on public.expenses;
create policy "expenses_editor_insert"
on public.expenses for insert to authenticated
with check (
  (select private.can_edit_trip(expenses.trip_id))
  and created_by = (select auth.uid())
  and exists (
    select 1 from public.trip_members tm
    where tm.trip_id = expenses.trip_id
      and tm.user_id = expenses.paid_by_user_id
  )
);

drop policy if exists "expenses_editor_update" on public.expenses;
create policy "expenses_editor_update"
on public.expenses for update to authenticated
using ((select private.can_edit_trip(expenses.trip_id)))
with check (
  (select private.can_edit_trip(expenses.trip_id))
  and exists (
    select 1 from public.trip_members tm
    where tm.trip_id = expenses.trip_id
      and tm.user_id = expenses.paid_by_user_id
  )
);

drop policy if exists "splits_editor_insert" on public.expense_splits;
create policy "splits_editor_insert"
on public.expense_splits for insert to authenticated
with check (
  exists (
    select 1 from public.expenses e
    where e.id = expense_splits.expense_id
      and (select private.can_edit_trip(e.trip_id))
      and exists (
        select 1 from public.trip_members tm
        where tm.trip_id = e.trip_id
          and tm.user_id = expense_splits.user_id
      )
  )
);

drop policy if exists "splits_editor_update" on public.expense_splits;
create policy "splits_editor_update"
on public.expense_splits for update to authenticated
using (
  exists (
    select 1 from public.expenses e
    where e.id = expense_splits.expense_id
      and (select private.can_edit_trip(e.trip_id))
  )
)
with check (
  exists (
    select 1 from public.expenses e
    where e.id = expense_splits.expense_id
      and (select private.can_edit_trip(e.trip_id))
      and exists (
        select 1 from public.trip_members tm
        where tm.trip_id = e.trip_id
          and tm.user_id = expense_splits.user_id
      )
  )
);

drop policy if exists "settlements_editor_insert" on public.settlements;
create policy "settlements_editor_insert"
on public.settlements for insert to authenticated
with check (
  (select private.can_edit_trip(settlements.trip_id))
  and created_by = (select auth.uid())
  and exists (
    select 1 from public.trip_members tm
    where tm.trip_id = settlements.trip_id
      and tm.user_id = settlements.from_user_id
  )
  and exists (
    select 1 from public.trip_members tm
    where tm.trip_id = settlements.trip_id
      and tm.user_id = settlements.to_user_id
  )
);

drop policy if exists "settlements_editor_update" on public.settlements;
create policy "settlements_editor_update"
on public.settlements for update to authenticated
using ((select private.can_edit_trip(settlements.trip_id)))
with check (
  (select private.can_edit_trip(settlements.trip_id))
  and created_by = (select auth.uid())
  and exists (
    select 1 from public.trip_members tm
    where tm.trip_id = settlements.trip_id
      and tm.user_id = settlements.from_user_id
  )
  and exists (
    select 1 from public.trip_members tm
    where tm.trip_id = settlements.trip_id
      and tm.user_id = settlements.to_user_id
  )
);

drop policy if exists "checklist_editor_insert" on public.checklist_items;
create policy "checklist_editor_insert"
on public.checklist_items for insert to authenticated
with check (
  (select private.can_edit_trip(checklist_items.trip_id))
  and created_by = (select auth.uid())
  and (
    assigned_to is null
    or exists (
      select 1 from public.trip_members tm
      where tm.trip_id = checklist_items.trip_id
        and tm.user_id = checklist_items.assigned_to
    )
  )
);

drop policy if exists "checklist_editor_update" on public.checklist_items;
create policy "checklist_editor_update"
on public.checklist_items for update to authenticated
using ((select private.can_edit_trip(checklist_items.trip_id)))
with check (
  (select private.can_edit_trip(checklist_items.trip_id))
  and (
    assigned_to is null
    or exists (
      select 1 from public.trip_members tm
      where tm.trip_id = checklist_items.trip_id
        and tm.user_id = checklist_items.assigned_to
    )
  )
);
