import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const app = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const audit = (await readFile(new URL('../supabase/migrations/20261222055804_v1_3_workspace_activity_history.sql', import.meta.url), 'utf8')).replace(/\s+/g, ' ').toLowerCase();
const membership = (await readFile(new URL('../supabase/migrations/20261222020954_harden_trip_related_record_membership_checks.sql', import.meta.url), 'utf8')).replace(/\s+/g, ' ').toLowerCase();
const commentPolicy = (await readFile(new URL('../supabase/migrations/20261222021645_require_membership_for_comment_author_updates.sql', import.meta.url), 'utf8')).replace(/\s+/g, ' ').toLowerCase();

test('workspace activity log is RLS protected and read-only to trip members', () => {
  assert.ok(audit.includes('create table if not exists public.activity_events'));
  assert.ok(audit.includes('alter table public.activity_events enable row level security'));
  assert.ok(audit.includes('revoke all on public.activity_events from public, anon, authenticated'));
  assert.ok(audit.includes('grant select on public.activity_events to authenticated'));
  assert.ok(audit.includes('create policy activity_events_member_read'));
  assert.ok(audit.includes('using ((select private.is_trip_member(trip_id)))'));
});

test('audit trigger function is tightly scoped and logs each workspace record type', () => {
  assert.ok(audit.includes('create or replace function private.capture_workspace_activity()'));
  assert.ok(audit.includes('security definer'));
  assert.ok(audit.includes("set search_path = ''"));
  assert.ok(audit.includes('if v_actor_id is null then'));
  assert.ok(audit.includes('private.is_trip_member(v_trip_id)'));
  assert.ok(audit.includes('revoke all on function private.capture_workspace_activity() from public, anon, authenticated'));
  for (const trigger of [
    'audit_trip_update on public.trips',
    'audit_itinerary_activity on public.itinerary_items',
    'audit_expense_activity on public.expenses',
    'audit_checklist_activity on public.checklist_items',
    'audit_reservation_activity on public.reservations',
    'audit_poll_activity on public.polls',
    'audit_settlement_activity on public.settlements',
    'audit_comment_activity on public.trip_comments'
  ]) assert.ok(audit.includes(trigger), 'Missing trigger: ' + trigger);
});

test('repayment history supports safe updates without changing creator or trip ownership', () => {
  assert.ok(app.includes('function openSettlementModal(settlement=null,preset=null)') || app.includes('function openSettlementModal(settlement=null)'));
  assert.ok(app.includes('data-edit-settlement='));
  assert.ok(app.includes('data-delete-settlement='));
  assert.ok(app.includes('people(settlement.from_user_id)'));
  assert.ok(app.includes('people(settlement.to_user_id)'));
  assert.ok(app.includes('created_by===state.user.id'));
  assert.ok(app.includes("db.from('settlements').update(payload).eq('id',settlement.id).eq('trip_id',state.trip.id)"));
  assert.ok(membership.includes('create policy "settlements_editor_update"'));
  assert.ok(membership.includes('created_by = (select auth.uid())'));
  assert.ok(membership.includes('tm.user_id = settlements.from_user_id'));
  assert.ok(membership.includes('tm.user_id = settlements.to_user_id'));
});

test('comment editing and deletion are limited to the author or trip owner', () => {
  assert.ok(app.includes('function openCommentModal(comment)'));
  assert.ok(app.includes('comment.author_id===state.user.id||isOwner()'));
  assert.ok(app.includes('data-edit-comment='));
  assert.ok(app.includes('data-delete-comment='));
  assert.ok(commentPolicy.includes('author_id = (select auth.uid())'));
  assert.ok(commentPolicy.includes('or private.is_trip_owner(trip_comments.trip_id)'));
});

test('trip overview shows upcoming reservations and recent workspace activity', () => {
  assert.ok(app.includes('NEXT BOOKINGS'));
  assert.ok(app.includes('WORKSPACE HISTORY'));
  assert.ok(app.includes('state.activityEvents.slice(0,8)'));
  assert.ok(app.includes("db.from('activity_events').select('*').eq('trip_id',id)"));
  assert.ok(app.includes('activity_events'));
});
