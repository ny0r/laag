import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const migrationPath = new URL('../supabase/migrations/20261222021600_restrict_trip_invite_function_to_authenticated.sql', import.meta.url);
const sql = (await readFile(migrationPath, 'utf8')).replace(/\s+/g, ' ').toLowerCase();

test('invite RPC is not executable by PUBLIC or anon', () => {
  assert.match(sql, /revoke all on function public\.join_trip_with_invite\(text\) from public/);
  assert.match(sql, /revoke all on function public\.join_trip_with_invite\(text\) from anon/);
});

test('invite RPC remains executable by authenticated users', () => {
  assert.match(sql, /grant execute on function public\.join_trip_with_invite\(text\) to authenticated/);
});
