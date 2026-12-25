-- Laag V2.5: one optional receipt per expense.
-- Files live in the private trip-files bucket, so its member-read and
-- editor-write policies already apply.
alter table public.expenses
  add column receipt_path text
  check (receipt_path is null or starts_with(receipt_path, trip_id::text || '/receipts/'));

grant update (receipt_path) on table public.expenses to authenticated;
