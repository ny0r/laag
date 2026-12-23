import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const app=await readFile(new URL('../index.html',import.meta.url),'utf8');
const migration=await readFile(new URL('../supabase/migrations/20261222113503_v1_9_trip_archive_restore.sql',import.meta.url),'utf8');
const pkg=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));

function section(source,startMarker,endMarker){
  const start=source.indexOf(startMarker);
  const end=source.indexOf(endMarker,start+startMarker.length);
  assert.ok(start>=0&&end>start,'Missing section: '+startMarker);
  return source.slice(start,end);
}

test('V1.9 adds reversible archive metadata without deleting trip content',()=>{
  assert.match(migration,/add column if not exists archived_at timestamptz/i);
  assert.match(migration,/add column if not exists archived_by uuid references auth\.users\(id\) on delete set null/i);
  assert.match(migration,/where archived_at is not null/i);
  const archive=section(migration,'create or replace function private.archive_trip','create or replace function private.restore_trip');
  const restore=section(migration,'create or replace function private.restore_trip','revoke all on function private.archive_trip');
  for(const fn of [archive,restore]){
    assert.match(fn,/security definer/i);
    assert.match(fn,/set search_path = ''/i);
    assert.match(fn,/auth\.uid\(\)/i);
    assert.match(fn,/owner_id is distinct from v_caller/i);
    assert.match(fn,/for update/i);
    assert.match(fn,/deletion_started_at is not null/i);
  }
  assert.match(archive,/set archived_at = now\(\)/i);
  assert.match(archive,/archived_by = v_caller/i);
  assert.match(restore,/set archived_at = null/i);
  assert.match(restore,/archived_by = null/i);
  assert.doesNotMatch(archive,/delete\s+from\s+public\./i);
  assert.doesNotMatch(restore,/delete\s+from\s+public\./i);
});

test('archived trips are readable but the database helper removes edit capability',()=>{
  const canEdit=section(migration,'create or replace function private.can_edit_trip','revoke all on function private.can_edit_trip');
  assert.match(canEdit,/tm\.role in \('owner','editor'\)/i);
  assert.match(canEdit,/t\.archived_at is null/i);
  assert.match(migration,/create or replace function private\.is_trip_archived\(p_trip_id uuid\)/i);
  assert.doesNotMatch(migration,/drop policy if exists trips_member_read/i,'The existing trip member-read policy remains intact.');
  assert.doesNotMatch(migration,/drop policy if exists trip_photos_member_read/i,'The existing photo member-read policy remains intact.');
  assert.match(migration,/revoke insert, update on public\.trips from public, anon, authenticated/i);
  assert.match(migration,/grant insert \([\s\S]*owner_id\s*\)\s*on public\.trips to authenticated/i);
  assert.match(migration,/grant update \([\s\S]*updated_at\s*\)\s*on public\.trips to authenticated/i);
  const tripUpdateGrant=section(migration,'grant update (','on public.trips to authenticated;');
  assert.doesNotMatch(tripUpdateGrant,/archived_at|archived_by|deletion_started_at/i);
});

test('archived trips reject content writes, role changes, new invites and votes',()=>{
  for(const policy of [
    'owner_add_members','owner_change_members','owner_remove_members',
    'owner_create_invites','owner_delete_invites',
    'comments_member_add','comments_author_or_owner_update','comments_author_or_owner_delete',
    'members_vote_self','members_change_own_vote','members_remove_own_vote'
  ]){
    assert.match(migration,new RegExp('drop policy if exists '+policy,'i'),'Missing replacement for '+policy);
  }
  assert.match(migration,/t\.archived_at is null[\s\S]*t\.deletion_started_at is null/i);
  assert.match(migration,/not \(select private\.is_trip_archived\(trip_id\)\)/i);
  const invite=section(migration,'create or replace function private.accept_trip_invite','revoke all on function private.accept_trip_invite');
  assert.match(invite,/t\.archived_at is null/i);
  assert.match(invite,/t\.deletion_started_at is null/i);
  assert.match(invite,/for update of i, t/i);
  const deleteHelper=section(migration,'create or replace function private.begin_trip_deletion','create or replace function public.begin_trip_deletion');
  const deleteWrapper=section(migration,'create or replace function public.begin_trip_deletion','revoke all on function public.begin_trip_deletion');
  assert.match(deleteHelper,/security definer/i);
  assert.match(deleteHelper,/auth\.uid\(\)/i);
  assert.match(deleteWrapper,/security invoker/i);
  assert.doesNotMatch(deleteWrapper,/security definer/i);
  assert.match(migration,/t\.archived_at is null[\s\S]*returning t\.id into v_trip_id/i);
});

test('V1.9 UI exposes an archive list, owner restore, and read-only archived trip mode',()=>{
  assert.match(app,/const views = \[[^\]]*'archive'[^\]]*\]/);
  assert.match(app,/data-view="archive"[^>]*>[^<]*<span[^>]*>▤<\/span>Archived trips/);
  assert.match(app,/function renderArchive\(\)/);
  assert.match(app,/data-open-archived-trip=/);
  assert.match(app,/data-restore-trip=/);
  assert.match(app,/function renderArchivedBanner\(\)/);
  assert.match(app,/isTripOwner\(\)\?'<button[^']*id="restoreArchivedTrip"/);
  assert.match(app,/const canEdit = \(\) => !state\.trip\?\.archived_at/);
  assert.match(app,/const isOwner = \(\) => !state\.trip\?\.archived_at/);
  assert.match(app,/state\.trip\?\.archived_at\?'<p class="subtle-note">This trip is archived and read-only/);
  assert.match(app,/db\.rpc\('archive_trip'/);
  assert.match(app,/db\.rpc\('restore_trip'/);
  assert.match(app,/function restoreTrip\(tripId\)/);
  assert.match(app,/if\(!canEdit\(\)\|\|!state\.trip\|\|!state\.user\|\|form\.dataset\.submitting==='true'\)return;/);
  assert.ok(app.includes('!p.is_closed&&!state.trip?.archived_at&&canEdit()?`<button class="poll-vote"'),'Archived polls must not offer vote actions.');
  assert.ok(['1.9.0','2.0.0','2.1.0','2.2.0'].includes(pkg.version));
  assert.equal(pkg.dependencies,undefined);
  assert.ok(pkg.scripts['test:security'].includes('tests/v1-9-trip-archive.test.js'));
});
