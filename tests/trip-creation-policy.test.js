import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const migrationPath = new URL('../supabase/migrations/20261222023704_allow_trip_owner_to_read_new_trip.sql', import.meta.url);
const sql = (await readFile(migrationPath, 'utf8')).replace(/\s+/g, ' ').toLowerCase();

test('trip owners can read their new trip before membership insertion completes', () => {
  assert.ok(sql.includes('drop policy if exists trips_member_read on public.trips'));
  assert.ok(sql.includes('create policy trips_member_read on public.trips for select to authenticated'));
  assert.ok(sql.includes('owner_id = (select auth.uid())'));
  assert.ok(sql.includes('or (select private.is_trip_member(trips.id))'));
});
