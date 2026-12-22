import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const migrationPath = new URL('../supabase/migrations/20261222022139_revoke_public_execute_on_private_helpers.sql', import.meta.url);
const sql = (await readFile(migrationPath, 'utf8')).replace(/\\s+/g, ' ').toLowerCase();
const helpers = ['is_trip_member', 'can_edit_trip', 'is_trip_owner', 'shares_trip_with'];

test('private helper functions revoke PUBLIC and anon execution', () => {
  for (const helper of helpers) {
    assert.ok(sql.includes(`revoke all on function private.${helper}(uuid) from public, anon;`));
  }
});

test('private helper functions remain executable by authenticated users', () => {
  for (const helper of helpers) {
    assert.ok(sql.includes(`grant execute on function private.${helper}(uuid) to authenticated;`));
  }
});
