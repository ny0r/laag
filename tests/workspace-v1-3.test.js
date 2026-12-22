import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const app = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const audit = (await readFile(new URL('../supabase/migrations/20261222055804_v1_3_workspace_activity_history.sql', import.meta.url), 'utf8')).replace(/\\s+/g, ' ').toLowerCase();
const membership = (await readFile(new URL('../supabase/migrations/20261222020954_harden_trip_related_record_membership_checks.sql', import.meta.url), 'utf8')).replace(/\\s+/g, ' ').toLowerCase();
const commentPolicy = (await readFile(new URL('../supabase/migrations/20261222021645_require_membership_for_comment_author_updates.sql', import.meta.url), 'utf8')).replace(/\\s+/g, ' ').toLowerCase();

test('workspace activity log is RLS protected and read-only to trip members', () => {
  assert.match(audit, /create table if not exists public\\.activity_events/);
  assert.match(audit, /alter table public\\.activity_events enable row level security/);
  assert.match(audit, /revoke all on public\\.activity_events from public, anon, authenticated/);
  assert.match(audit, /grant select on public\\.activity_events to authenticated/);
  assert.match(audit, /create policy activity_events_member_read[\\s\\S]*?using \\(\\(select private\\.is_trip_member\\(trip_id\\)\\)\\)/);
});

test('audit trigger function is tightly scoped and logs each workspace record type', () => {
  assert.match(audit, /create or replace function private\\.capture_workspace_activity/);
  assert.match(audit, /security definer/);
  assert.match(audit, /set search_path = ''/);
  assert.match(audit, /if v_actor_id is null then/);
  assert.match(audit, /private\\.is_trip_member\\(v_trip_id\\)/);
  assert.match(audit, /revoke all on function private\\.capture_workspace_activity\\(\\) from public, anon, authenticated/);
  for (const table of ['trips','itinerary_items','expenses','checklist_items','reservations','polls','settlements','trip_comments']) {
    assert.match(audit, new RegExp('audit_' + (table === 'trips' ? 'trip_update' : table.replace('itinerary_items','itinerary_activity').replace('checklist_items','checklist_activity').replace('settlements','settlement_activity').replace('trip_comments','comment_activity').replace('expenses','expense_activity').replace('reservations','reservation_activity').replace('polls','poll_activity')) + '[\\s\\S]*?on public\\.' + table));
  }
});

test('repayment history supports safe updates without changing creator or trip ownership', () => {
  assert.match(app, /function openSettlementModal\\(settlement=null\\)/);
  assert.match(app, /data-edit-settlement=/);
  assert.match(app, /data-delete-settlement=/);
  assert.match(app, /created_by===state\\.user\\.id/);
  assert.match(app, /db\\.from\\('settlements'\\)\\.update\\(payload\\)\\.eq\\('id',settlement\\.id\\)\\.eq\\('trip_id',state\\.trip\\.id\\)/);
  assert.match(membership, /create policy "settlements_editor_update"/);
  assert.match(membership, /created_by = \\(select auth\\.uid\\(\\)\\)/);
  assert.match(membership, /tm\\.user_id = settlements\\.from_user_id/);
  assert.match(membership, /tm\\.user_id = settlements\\.to_user_id/);
});

test('comment editing and deletion are limited to the author or trip owner', () => {
  assert.match(app, /function openCommentModal\\(comment\\)/);
  assert.match(app, /comment\\.author_id===state\\.user\\.id\\|\\|isOwner\\(\\)/);
  assert.match(app, /data-edit-comment=/);
  assert.match(app, /data-delete-comment=/);
  assert.match(commentPolicy, /author_id = \\(select auth\\.uid\\(\\)\\)/);
  assert.match(commentPolicy, /or private\\.is_trip_owner\\(trip_comments\\.trip_id\\)/);
});

test('trip overview shows upcoming reservations and recent workspace activity', () => {
  assert.match(app, /NEXT BOOKINGS/);
  assert.match(app, /WORKSPACE HISTORY/);
  assert.match(app, /state\\.activityEvents\\.slice\\(0,8\\)/);
  assert.match(app, /db\\.from\\('activity_events'\\)\\.select\\('\*'\\)\\.eq\\('trip_id',id\\)/);
  assert.match(app, /activity_events/);
});
