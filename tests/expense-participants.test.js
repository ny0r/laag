import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const sql = (await readFile(new URL('../supabase/migrations/20261222224911_keep_expense_participants_on_edit.sql', import.meta.url), 'utf8')).toLowerCase();

test('editing an expense re-divides it among its original participants only', () => {
  assert.match(sql, /update public\\.expense_splits/);
  assert.doesNotMatch(sql, /(insert into|delete from) public\\.expense_splits/);
  assert.match(sql, /security invoker/);
  assert.match(sql, /private\\.can_edit_trip\\(v_trip_id\\)/);
});
