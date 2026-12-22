import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const app = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const deleteMigration = (await readFile(new URL('../supabase/migrations/20261222031533_add_owner_only_trip_deletion.sql', import.meta.url), 'utf8')).replace(/\s+/g, ' ').toLowerCase();
const prepareMigration = (await readFile(new URL('../supabase/migrations/20261222031706_prepare_trip_deletion_and_block_new_uploads.sql', import.meta.url), 'utf8')).replace(/\s+/g, ' ').toLowerCase();
const v19Migration = (await readFile(new URL('../supabase/migrations/20261222113503_v1_9_trip_archive_restore.sql', import.meta.url), 'utf8')).replace(/\s+/g, ' ').toLowerCase();
const restrictMigration = (await readFile(new URL('../supabase/migrations/20261222031910_restrict_trip_delete_to_owner_rpc.sql', import.meta.url), 'utf8')).replace(/\s+/g, ' ').toLowerCase();

test('delete_trip is an owner-checked SECURITY DEFINER function restricted to authenticated users', () => {
  assert.match(deleteMigration, /create or replace function public\.delete_trip\(p_trip_id uuid\)/);
  assert.match(restrictMigration, /security definer/);
  assert.match(restrictMigration, /set search_path = ''/);
  assert.match(restrictMigration, /revoke delete on table public\.trips from public, anon, authenticated/);
  assert.match(restrictMigration, /t\.owner_id = \(select auth\.uid\(\)\)/);
  assert.match(deleteMigration, /t\.owner_id = \(select auth\.uid\(\)\)/);
  assert.match(deleteMigration, /revoke all on function public\.delete_trip\(uuid\) from public, anon/);
  assert.match(deleteMigration, /grant execute on function public\.delete_trip\(uuid\) to authenticated/);
});

test('trip deletion preparation is owner-only and idempotent', () => {
  assert.match(prepareMigration, /add column if not exists deletion_started_at timestamptz/);
  assert.match(prepareMigration, /create or replace function public\.begin_trip_deletion/);
  assert.match(prepareMigration, /owner_id = \(select auth\.uid\(\)\)/);
  assert.match(prepareMigration, /coalesce\(t\.deletion_started_at, now\(\)\)/);
  assert.match(prepareMigration, /grant execute on function public\.begin_trip_deletion\(uuid\) to authenticated/);
  assert.match(v19Migration, /create or replace function private\.begin_trip_deletion\(p_trip_id uuid\)/);
  assert.match(v19Migration, /create or replace function public\.begin_trip_deletion\(p_trip_id uuid\)/);
  assert.match(v19Migration, /private\.begin_trip_deletion\(uuid\) to authenticated/);
  assert.match(v19Migration, /public\.begin_trip_deletion\(uuid\) to authenticated/);
  assert.match(v19Migration, /t\.archived_at is null/);
  const beginHelper=v19Migration.slice(v19Migration.indexOf('create or replace function private.begin_trip_deletion'),v19Migration.indexOf('create or replace function public.begin_trip_deletion'));
  const beginWrapper=v19Migration.slice(v19Migration.indexOf('create or replace function public.begin_trip_deletion'),v19Migration.indexOf('revoke all on function public.begin_trip_deletion'));
  assert.match(beginHelper,/security definer/);
  assert.match(beginHelper,/set search_path = ''/);
  assert.match(beginWrapper,/security invoker/);
});

test('trip deletion finalization requires owner and prepared state', () => {
  assert.match(prepareMigration, /t\.deletion_started_at is not null/);
  assert.match(prepareMigration, /grant execute on function public\.delete_trip\(uuid\) to authenticated/);
});

test('storage uploads are blocked after deletion begins', () => {
  assert.match(prepareMigration, /drop policy if exists trip_files_editor_upload on storage\.objects/);
  assert.match(prepareMigration, /t\.deletion_started_at is null/);
});

test('UI requires an exact trip-name confirmation and warns about shared deletion', () => {
  const start = app.indexOf('function openEditTripModal()');
  const end = app.indexOf('function openActivityModal(', start);
  assert.ok(start >= 0 && end > start);
  const block = app.slice(start, end);
  assert.match(block, /Delete this trip/);
  assert.match(block, /permanently removes the trip for everyone/);
  assert.match(block, /confirmTripName/);
  assert.match(block, /\$\('confirmTripName'\)\.value!==t\.name/);
  assert.match(block, /if\(!isOwner\(\)\)return/);
});

test('client prepares deletion, cleans paginated storage, then invokes database deletion', () => {
  const start = app.indexOf('function openEditTripModal()');
  const end = app.indexOf('function openActivityModal(', start);
  const block = app.slice(start, end);
  const begin = block.indexOf("db.rpc('begin_trip_deletion'");
  const collect = block.indexOf("collectStorageObjectPaths('trip-files',tripId)");
  const remove = block.indexOf(".storage.from('trip-files').remove");
  const finish = block.indexOf("db.rpc('delete_trip'");
  const collectorStart = app.indexOf('async function collectStorageObjectPaths(bucket,folder)');
  const collectorEnd = app.indexOf('function openEditTripModal()', collectorStart);
  const collector = app.slice(collectorStart, collectorEnd);
  assert.ok(begin >= 0 && collect > begin && remove > collect && finish > remove);
  assert.ok(collectorStart >= 0 && collectorEnd > collectorStart);
  assert.match(collector, /if\(entry\.id\|\|entry\.metadata\)/);
  assert.match(collector, /collectStorageObjectPaths\(bucket,folder\+'\/'\+entry\.name\)/);
  assert.match(collector, /offset\+=pageSize/);
  assert.match(block, /paths\.slice\(offset,offset\+100\)/);
  assert.match(block, /Deletion is safely paused/);
});

test('trip creation rollback uses owner-only RPCs rather than direct table DELETE', () => {
  const start = app.indexOf('function openTripModal()');
  const end = app.indexOf('function openEditTripModal()', start);
  const block = app.slice(start, end);
  assert.match(block, /if\(memberError\)\{/);
  assert.match(block, /db\.rpc\('begin_trip_deletion'/);
  assert.match(block, /db\.rpc\('delete_trip'/);
  assert.doesNotMatch(block, /db\.from\('trips'\)\.delete/);
});

test('successful trip deletion clears active client-side trip state', () => {
  const block = app.slice(app.indexOf("function openEditTripModal()"), app.indexOf("function openActivityModal("));
  for (const fragment of ['state.trip=null','state.members=[]','state.itinerary=[]','state.expenses=[]','state.files=[]','state.photos=[]','await loadTrips()']) {
    assert.ok(block.includes(fragment), `Missing cleanup step: ${fragment}`);
  }
});
