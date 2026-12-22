-- Add indexes for foreign-key columns that lacked a leading-column index.
-- These support joins and keep referenced-row deletes/updates efficient.
create index if not exists checklist_items_assigned_to_idx on public.checklist_items (assigned_to);
create index if not exists checklist_items_created_by_idx on public.checklist_items (created_by);

create index if not exists expense_splits_user_id_idx on public.expense_splits (user_id);

create index if not exists expenses_created_by_idx on public.expenses (created_by);
create index if not exists expenses_paid_by_user_id_idx on public.expenses (paid_by_user_id);

create index if not exists itinerary_items_created_by_idx on public.itinerary_items (created_by);

create index if not exists poll_options_poll_id_idx on public.poll_options (poll_id);

create index if not exists poll_votes_option_id_idx on public.poll_votes (option_id);
create index if not exists poll_votes_user_id_idx on public.poll_votes (user_id);

create index if not exists polls_created_by_idx on public.polls (created_by);

create index if not exists reservations_created_by_idx on public.reservations (created_by);

create index if not exists settlements_created_by_idx on public.settlements (created_by);
create index if not exists settlements_from_user_id_idx on public.settlements (from_user_id);
create index if not exists settlements_to_user_id_idx on public.settlements (to_user_id);
create index if not exists settlements_trip_id_idx on public.settlements (trip_id);

create index if not exists trip_comments_author_id_idx on public.trip_comments (author_id);

create index if not exists trip_invites_created_by_idx on public.trip_invites (created_by);
create index if not exists trip_invites_trip_id_idx on public.trip_invites (trip_id);
