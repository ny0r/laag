import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const migrationPath = new URL('../supabase/migrations/20261222021730_require_membership_for_comment_author_updates.sql', import.meta.url);
const sql = (await readFile(migrationPath, 'utf8')).replace(/\s+/g, ' ').toLowerCase();

test('comment author updates require membership in the resulting trip', () => {
  assert.match(sql, /drop policy if exists comments_author_or_owner_update on public\.trip_comments/);
  assert.match(sql, /author_id = \(select auth\.uid\(\)\) and private\.is_trip_member\(trip_comments\.trip_id\)/);
});

test('trip owners retain comment moderation permission', () => {
  assert.match(sql, /or private\.is_trip_owner\(trip_comments\.trip_id\)/);
});
