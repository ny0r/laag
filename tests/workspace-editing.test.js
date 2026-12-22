import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const app = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const migration = (await readFile(new URL('../supabase/migrations/20261222130000_workspace_record_editing.sql', import.meta.url), 'utf8')).replace(/\s+/g, ' ').toLowerCase();

test('workspace records expose edit actions only to members who can edit', () => {
  for (const action of ['data-edit-itinerary', 'data-edit-expense', 'data-edit-task', 'data-edit-reservation', 'data-edit-poll']) {
    assert.ok(app.includes(action), 'Missing edit action: ' + action);
  }
  for (const fn of ['openActivityModal(item=null)', 'openExpenseModal(expense=null)', 'openTaskModal(task=null)', 'openReservationModal(reservation=null)', 'openPollModal(poll=null)']) {
    assert.ok(app.includes(fn), 'Missing editable form: ' + fn);
  }
  assert.match(app, /if\(!canEdit\(\)\)return/);
  assert.match(app, /data-edit-task[^]*?canEdit\(\)/);
});

test('expense edits atomically update the expense and its equal member splits', () => {
  assert.match(migration, /create or replace function public\.update_expense_with_equal_splits/);
  assert.match(migration, /security invoker/);
  assert.match(migration, /set search_path = ''/);
  assert.match(migration, /private\.can_edit_trip\(p_trip_id\)/);
  assert.match(migration, /delete from public\.expense_splits/);
  assert.match(migration, /insert into public\.expense_splits/);
  assert.match(migration, /revoke all on function public\.update_expense_with_equal_splits[^;]*from public, anon/);
  assert.match(migration, /grant execute on function public\.update_expense_with_equal_splits[^;]*to authenticated/);
});

test('poll option updates remain editor-only and preserve votes on retained options', () => {
  assert.match(migration, /create policy "options_editor_update"[\s\S]*?for update to authenticated using/);
  assert.match(migration, /create or replace function public\.update_poll_with_options/);
  assert.match(migration, /security invoker/);
  assert.match(migration, /set search_path = ''/);
  assert.match(migration, /poll_votes pv on pv\.option_id = ordered_options\.id/);
  assert.match(migration, /an option with votes cannot be removed/);
  assert.match(migration, /update public\.poll_options/);
  assert.match(migration, /insert into public\.poll_options/);
  assert.doesNotMatch(migration, /delete from public\.poll_votes/);
});
