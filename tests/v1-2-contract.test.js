import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const app = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const migration = (await readFile(new URL('../supabase/migrations/20261222030000_v1_2_atomic_expenses_and_member_identity_guard.sql', import.meta.url), 'utf8')).replace(/\s+/g, ' ').toLowerCase();

function section(source, start, end) {
  const a = source.indexOf(start);
  assert.notEqual(a, -1, `Missing source section: ${start}`);
  const b = source.indexOf(end, a + start.length);
  assert.notEqual(b, -1, `Missing source section terminator: ${end}`);
  return source.slice(a, b);
}

test('expense form calls one transactional RPC instead of two client inserts', () => {
  const block = section(app, 'function openExpenseModal()', 'function openTaskModal()');
  assert.match(block, /db\.rpc\('create_expense_with_equal_splits'/);
  assert.doesNotMatch(block, /db\.from\('expenses'\)\.insert/);
  assert.doesNotMatch(block, /db\.from\('expense_splits'\)\.insert/);
});

test('atomic expense RPC is SECURITY INVOKER and restricted to authenticated users', () => {
  assert.match(migration, /create or replace function public\.create_expense_with_equal_splits/);
  assert.match(migration, /security invoker/);
  assert.match(migration, /set search_path = ''/);
  assert.match(migration, /private\.can_edit_trip\(p_trip_id\)/);
  assert.match(migration, /tm\.user_id = p_paid_by_user_id/);
  assert.match(migration, /insert into public\.expense_splits/);
  assert.match(migration, /revoke all on function public\.create_expense_with_equal_splits[\s\S]*from public, anon/);
  assert.match(migration, /grant execute on function public\.create_expense_with_equal_splits[\s\S]*to authenticated/);
});

test('equal split calculation distributes remainder cents and preserves the total', () => {
  assert.match(migration, /v_total_cents := round\(p_amount \* 100\)::bigint/);
  assert.match(migration, /v_base_cents := v_total_cents \/ v_member_count/);
  assert.match(migration, /v_remainder_cents := v_total_cents % v_member_count/);
  assert.match(migration, /row_number\(\) over \(order by tm\.user_id\)/);
});

test('final expense function calculates member count and shares in one snapshot', async () => {
  const followup = (await readFile(new URL('../supabase/migrations/20261222030500_v1_2_consistent_expense_split_snapshot.sql', import.meta.url), 'utf8')).replace(/\s+/g, ' ').toLowerCase();
  assert.match(followup, /count\(\*\) over \(\) as member_count/);
  assert.match(followup, /row_number\(\) over \(order by tm\.user_id\)/);
  assert.match(followup, /get diagnostics v_split_count = row_count/);
});

test('trip member identity cannot be reassigned by an owner update', () => {
  assert.match(migration, /new\.user_id is distinct from old\.user_id/);
  assert.match(migration, /trip member identity cannot be changed/);
});

test('trip loading discards results from stale trip selections', () => {
  assert.match(app, /const sequence=\+\+tripLoadSequence/);
  assert.match(app, /sequence===tripLoadSequence&&state\.trip\?\.id===id&&state\.user\?\.id===userId/);
  assert.match(app, /if\(!isCurrent\(\)\)return;/);
});

test('sign-out clears all user-scoped trip data and pending refreshes', () => {
  const block = section(app, 'function clearSessionState()', 'function navigate(view)');
  for (const field of ['state.profile=null','state.trips=[]','state.members=[]','state.expenses=[]','state.files=[]','state.invites=[]']) {
    assert.ok(block.includes(field), `Missing session cleanup: ${field}`);
  }
  assert.match(block, /clearTimeout\(refreshTimer\)/);
  assert.match(block, /tripLoadSequence\+\+/);
});

test('poll realtime listeners are filtered to the current trip poll IDs', () => {
  const block = section(app, 'function subscribeRealtime()', 'function scheduleRefresh()');
  assert.match(block, /state\.polls\.forEach/);
  assert.match(block, /filter:`poll_id=eq\.\$\{p\.id\}`/);
  assert.doesNotMatch(block, /\['poll_votes','poll_options'\]/);
});

test('invitation creation and copying are separate actions', () => {
  const block = section(app, 'async function openInviteModal()', 'async function submitComment');
  assert.match(block, /id="createInvite"/);
  assert.match(block, /id="copyInvite"/);
  assert.match(block, /addEventListener\('click'/);
  assert.doesNotMatch(block, /button\.onclick/);
});

test('owners can list and revoke unused invitations through the client', () => {
  const block = section(app, 'async function loadOwnerInvites(tripId)', 'function bindCommonActions()');
  assert.match(block, /\.from\('trip_invites'\)\.select/);
  assert.match(block, /\.is\('accepted_at',null\)/);
  assert.match(block, /\.delete\(\)\.eq\('id'/);
  assert.match(block, /if\(!isOwner\(\)\|\|state\.trip\?\.id!==tripId\)return/);
});

test('password recovery requests email and handles the PASSWORD_RECOVERY session', () => {
  assert.match(app, /resetPasswordForEmail\(email,\{redirectTo\}\)/);
  assert.match(app, /if\(event==='PASSWORD_RECOVERY'\)/);
  assert.match(app, /db\.auth\.updateUser\(\{password\}\)/);
  assert.match(app, /password!==\$\('passwordConfirm'\)\.value/);
});

test('modal controls receive associated labels and keyboard focus stays inside', () => {
  const block = section(app, 'function openModal(title,eyebrow,html,onSubmit)', 'function openTripModal()');
  assert.match(block, /label\.htmlFor=control\.id/);
  assert.match(block, /if\(event\.key==='Tab'\)/);
  assert.match(block, /modalReturnFocus\.focus\(\)/);
  assert.match(app, /:focus-visible/);
});

test('sync indicator has connecting, synced and error states', () => {
  assert.match(app, /id="syncStatus" data-state="connecting"/);
  assert.match(app, /setSyncStatus\('synced','Cloud synced'\)/);
  assert.match(app, /setSyncStatus\('error','Sync issue'\)/);
});

test('default dates use the local calendar rather than UTC ISO slicing', () => {
  const today = section(app, 'const today =', 'const money =');
  assert.match(today, /getFullYear\(\)/);
  assert.match(today, /getMonth\(\)/);
  assert.doesNotMatch(today, /toISOString\(\)/);
});
