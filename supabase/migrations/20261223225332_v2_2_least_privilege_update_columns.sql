-- Laag V2.2: enforce least-privilege UPDATE column grants.
--
-- RLS limits which rows a member can update. Column grants separately limit
-- which fields an editor can change, so mutable content edits cannot rewrite
-- row identity, trip ownership, creator metadata, or relationship keys.
--
-- The browser app only updates the listed columns. The expense and poll RPCs
-- are SECURITY INVOKER functions, so their required columns are explicitly
-- granted here rather than relying on function-owner bypass privileges.

revoke update on table
  public.itinerary_items,
  public.checklist_items,
  public.expenses,
  public.expense_splits,
  public.polls,
  public.poll_options,
  public.poll_votes,
  public.reservations,
  public.settlements,
  public.trip_comments,
  public.trip_invites,
  public.profiles
from authenticated;

-- Itinerary editor forms and calendar rescheduling.
grant update (
  title,
  activity_date,
  start_time,
  end_time,
  location,
  category,
  cost,
  notes,
  updated_at
) on table public.itinerary_items to authenticated;

-- Checklist completion and task editing.
grant update (
  title,
  list_name,
  assigned_to,
  due_date,
  is_done,
  updated_at
) on table public.checklist_items to authenticated;

-- The SECURITY INVOKER expense RPC updates business fields only.
grant update (
  title,
  amount,
  category,
  paid_by_user_id,
  expense_date,
  notes
) on table public.expenses to authenticated;

-- The expense RPC recalculates shares but must not reassign split ownership.
grant update (share_amount)
on table public.expense_splits to authenticated;

-- The SECURITY INVOKER poll RPC edits the question and open/closed state.
grant update (question, is_closed)
on table public.polls to authenticated;

-- The SECURITY INVOKER poll RPC edits option labels only.
grant update (label)
on table public.poll_options to authenticated;

-- Poll upsert sends these three fields on conflict. RLS still pins user_id
-- to auth.uid() and requires owner/editor membership in the trip.
grant update (poll_id, option_id, user_id)
on table public.poll_votes to authenticated;

-- Reservation editor form.
grant update (
  title,
  reservation_type,
  status,
  provider,
  confirmation_code,
  start_at,
  end_at,
  amount,
  location,
  notes
) on table public.reservations to authenticated;

-- Repayment editor; creator and trip identity remain immutable.
grant update (
  from_user_id,
  to_user_id,
  amount,
  settled_at
) on table public.settlements to authenticated;

-- Trip notes are edited by changing their body only.
grant update (body)
on table public.trip_comments to authenticated;

-- profiles are created at sign-up and trip_invites are inserted/revoked;
-- neither table has a browser-side UPDATE workflow.
