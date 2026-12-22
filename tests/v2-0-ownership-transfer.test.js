import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const app = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const migration = await readFile(new URL('../supabase/migrations/20261222223226_v2_0_ownership_transfer.sql', import.meta.url), 'utf8');
const triggerCompatibility = await readFile(new URL('../supabase/migrations/20261222223528_v2_0_owner_guard_compat.sql', import.meta.url), 'utf8');

function section(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start + startMarker.length);
  assert.ok(start >= 0 && end > start, 'Missing section: ' + startMarker);
  return source.slice(start, end);
}

test('V2.0 enforces a single owner membership per trip', () => {
  assert.match(migration, /create unique index if not exists trip_members_one_owner_per_trip_idx[\s\S]*where role = 'owner'/i);
  assert.match(migration, /revoke update on table public\.trip_members/i);
  assert.match(migration, /grant update \(role\) on table public\.trip_members to authenticated/i);
  const rolePolicy = section(migration, 'create policy owner_change_members', 'drop policy if exists owner_remove_members');
  assert.match(rolePolicy, /role in \('editor', 'viewer'\)/i);
  assert.match(rolePolicy, /user_id <> \(select auth\.uid\(\)\)/i);
  assert.match(migration, /and role = 'owner'/i, 'Owner bootstrap cannot create an extra owner row.');
});

test('ownership transfer is atomic, owner checked, active-trip-only and member-only', () => {
  const transfer = section(migration, 'create or replace function private.transfer_trip_ownership', 'revoke all on function private.transfer_trip_ownership');
  for (const required of [
    /security definer/i,
    /set search_path = ''/i,
    /auth\.uid\(\)/i,
    /for update/i,
    /owner_id is distinct from v_caller/i,
    /v_archived_at is not null or v_deletion_started_at is not null/i,
    /v_target_role not in \('editor', 'viewer'\)/i,
    /set role = 'editor'/i,
    /set role = 'owner'/i,
    /set owner_id = p_new_owner_id/i,
    /return p_new_owner_id/i
  ]) assert.match(transfer, required);
  assert.match(migration, /create or replace function public\.transfer_trip_ownership[\s\S]*security invoker/i);
  assert.match(migration, /revoke all on function public\.transfer_trip_ownership\(uuid, uuid\) from public, anon/i);
  assert.match(migration, /grant execute on function public\.transfer_trip_ownership\(uuid, uuid\) to authenticated/i);
  assert.doesNotMatch(transfer, /delete\s+from\s+public\./i);
});

test('member removal and role edits remain owner-only and cannot alter archived trips', () => {
  const removal = section(migration, 'create policy owner_remove_members', 'create or replace function private.transfer_trip_ownership');
  assert.match(removal, /private\.is_trip_owner\(trip_id\)/i);
  assert.match(removal, /user_id <> \(select auth\.uid\(\)\)/i);
  assert.match(removal, /role <> 'owner'/i);
  assert.match(removal, /t\.archived_at is null/i);
  assert.match(removal, /t\.deletion_started_at is null/i);
});

test('crew UI only offers owner transfer to current owners and refreshes the new role', () => {
  assert.match(app, /data-transfer-owner=/);
  assert.match(app, /function transferTripOwnership\(/);
  assert.match(app, /db\.rpc\('transfer_trip_ownership'/);
  assert.match(app, /await loadTrips\(\)/);
  assert.match(app, /You are now an editor/i);
  assert.match(app, /isOwner\(\)&&m\.user_id!==state\.user\.id/);
});

test('ownership handover respects the legacy membership-owner trigger', () => {
  const transfer = section(triggerCompatibility, 'create or replace function private.transfer_trip_ownership', 'revoke all on function private.transfer_trip_ownership');
  const ownerUpdate = transfer.indexOf('update public.trips');
  const previousOwnerDemotion = transfer.indexOf("set role = 'editor'");
  const nextOwnerPromotion = transfer.indexOf("set role = 'owner'");
  assert.ok(ownerUpdate >= 0 && previousOwnerDemotion > ownerUpdate && nextOwnerPromotion > previousOwnerDemotion);
  assert.match(transfer, /guard_trip_member_roles trigger/i);
  assert.match(transfer, /security definer/i);
  assert.match(transfer, /set search_path = ''/i);
});
