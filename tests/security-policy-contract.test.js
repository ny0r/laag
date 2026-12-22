import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const migrationPath = new URL('../supabase/migrations/20261222020954_harden_trip_related_record_membership_checks.sql', import.meta.url);
const sql = (await readFile(migrationPath, 'utf8')).replace(/\s+/g, ' ').toLowerCase();

function policy(name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = sql.match(new RegExp('create policy "' + escaped + '"[\\s\\S]*?;'));
  assert.ok(match, `Missing policy definition: ${name}`);
  return match[0];
}

const cases = [
  {
    name: 'members_vote_self',
    required: [
      'on public.poll_votes for insert to authenticated',
      'user_id = (select auth.uid())',
      'where p.id = poll_votes.poll_id',
      'and o.id = poll_votes.option_id',
      'and p.is_closed = false',
      'private.is_trip_member(p.trip_id)'
    ]
  },
  {
    name: 'members_change_own_vote',
    required: [
      'on public.poll_votes for update to authenticated',
      'using (user_id = (select auth.uid()))',
      'where p.id = poll_votes.poll_id',
      'and o.id = poll_votes.option_id',
      'and p.is_closed = false',
      'private.is_trip_member(p.trip_id)'
    ]
  },
  {
    name: 'expenses_editor_insert',
    required: [
      'on public.expenses for insert to authenticated',
      'private.can_edit_trip(expenses.trip_id)',
      'created_by = (select auth.uid())',
      'tm.user_id = expenses.paid_by_user_id'
    ]
  },
  {
    name: 'expenses_editor_update',
    required: [
      'on public.expenses for update to authenticated',
      'private.can_edit_trip(expenses.trip_id)',
      'tm.user_id = expenses.paid_by_user_id'
    ]
  },
  {
    name: 'splits_editor_insert',
    required: [
      'on public.expense_splits for insert to authenticated',
      'private.can_edit_trip(e.trip_id)',
      'tm.user_id = expense_splits.user_id'
    ]
  },
  {
    name: 'splits_editor_update',
    required: [
      'on public.expense_splits for update to authenticated',
      'private.can_edit_trip(e.trip_id)',
      'tm.user_id = expense_splits.user_id'
    ]
  },
  {
    name: 'settlements_editor_insert',
    required: [
      'on public.settlements for insert to authenticated',
      'private.can_edit_trip(settlements.trip_id)',
      'created_by = (select auth.uid())',
      'tm.user_id = settlements.from_user_id',
      'tm.user_id = settlements.to_user_id'
    ]
  },
  {
    name: 'settlements_editor_update',
    required: [
      'on public.settlements for update to authenticated',
      'private.can_edit_trip(settlements.trip_id)',
      'created_by = (select auth.uid())',
      'tm.user_id = settlements.from_user_id',
      'tm.user_id = settlements.to_user_id'
    ]
  },
  {
    name: 'checklist_editor_insert',
    required: [
      'on public.checklist_items for insert to authenticated',
      'private.can_edit_trip(checklist_items.trip_id)',
      'created_by = (select auth.uid())',
      'assigned_to is null',
      'tm.user_id = checklist_items.assigned_to'
    ]
  },
  {
    name: 'checklist_editor_update',
    required: [
      'on public.checklist_items for update to authenticated',
      'private.can_edit_trip(checklist_items.trip_id)',
      'assigned_to is null',
      'tm.user_id = checklist_items.assigned_to'
    ]
  }
];

test('RLS policy migration contains every hardened policy', () => {
  for (const item of cases) assert.ok(policy(item.name), item.name);
});

for (const item of cases) {
  test(`${item.name} enforces its required access conditions`, () => {
    const definition = policy(item.name);
    for (const fragment of item.required) {
      assert.ok(definition.includes(fragment), `${item.name} is missing: ${fragment}`);
    }
  });
}

test('all hardened policies are restricted to authenticated users', () => {
  for (const item of cases) {
    assert.match(policy(item.name), / to authenticated/);
  }
});
