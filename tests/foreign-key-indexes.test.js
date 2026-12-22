import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const migrationPath = new URL('../supabase/migrations/20261222023000_add_unindexed_foreign_key_indexes.sql', import.meta.url);
const sql = (await readFile(migrationPath, 'utf8')).toLowerCase().replace(/\\s+/g, ' ');

const indexes = [
  'checklist_items_assigned_to_idx on public.checklist_items (assigned_to)',
  'checklist_items_created_by_idx on public.checklist_items (created_by)',
  'expense_splits_user_id_idx on public.expense_splits (user_id)',
  'expenses_created_by_idx on public.expenses (created_by)',
  'expenses_paid_by_user_id_idx on public.expenses (paid_by_user_id)',
  'itinerary_items_created_by_idx on public.itinerary_items (created_by)',
  'poll_options_poll_id_idx on public.poll_options (poll_id)',
  'poll_votes_option_id_idx on public.poll_votes (option_id)',
  'poll_votes_user_id_idx on public.poll_votes (user_id)',
  'polls_created_by_idx on public.polls (created_by)',
  'reservations_created_by_idx on public.reservations (created_by)',
  'settlements_created_by_idx on public.settlements (created_by)',
  'settlements_from_user_id_idx on public.settlements (from_user_id)',
  'settlements_to_user_id_idx on public.settlements (to_user_id)',
  'settlements_trip_id_idx on public.settlements (trip_id)',
  'trip_comments_author_id_idx on public.trip_comments (author_id)',
  'trip_invites_created_by_idx on public.trip_invites (created_by)',
  'trip_invites_trip_id_idx on public.trip_invites (trip_id)'
];

test('all 18 previously unindexed foreign-key columns receive an index', () => {
  for (const index of indexes) {
    assert.ok(sql.includes('create index if not exists ' + index), 'Missing index: ' + index);
  }
});
