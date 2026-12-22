import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const app = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const migration = await readFile(new URL('../supabase/migrations/20261222065448_v1_5_smart_notifications.sql', import.meta.url), 'utf8');
const reminderCleanup = await readFile(new URL('../supabase/migrations/20261222070117_v1_5_refresh_changed_reminders.sql', import.meta.url), 'utf8');

test('notification inbox subscribes only to the signed-in recipient channel', () => {
  assert.ok(app.includes("table:'trip_notifications',filter:'recipient_id=eq.'+userId"));
  assert.ok(app.includes('function subscribeNotificationRealtime()'));
  assert.ok(app.includes("eq('recipient_id',state.user.id)"));
  assert.ok(app.includes('function loadNotifications()'));
  assert.ok(app.includes('notificationCount'));
});

test('notification recipients can mark only their read timestamp', () => {
  assert.ok(migration.includes('grant update (read_at) on public.trip_notifications to authenticated;'));
  assert.ok(migration.includes('recipient_id = (select auth.uid())'));
  assert.ok(migration.includes('create policy trip_notifications_update_read_state'));
  assert.ok(app.includes("update({read_at:now})"));
  assert.ok(app.includes('function markAllNotificationsRead()'));
});

test('activity delivery is private, excludes the actor and checks per-trip category preferences', () => {
  assert.ok(migration.includes('create or replace function private.deliver_trip_activity_notification()'));
  assert.ok(migration.includes('security definer'));
  assert.ok(migration.includes("set search_path = ''"));
  assert.ok(migration.includes('revoke all on function private.deliver_trip_activity_notification() from public, anon, authenticated;'));
  assert.ok(migration.includes('member.user_id is distinct from new.actor_id'));
  for (const category of ['plans','reservations','expenses','checklists','polls','comments','repayments']) {
    assert.ok(migration.includes('coalesce(preference.'+category+', true)'), 'Missing category default: '+category);
  }
  assert.ok(migration.includes('coalesce(preference.muted, false) = false'));
  assert.ok(migration.includes('after insert on public.activity_events'));
});

test('notification tables have RLS and membership-cascade cleanup', () => {
  assert.ok(migration.includes('alter table public.notification_preferences enable row level security'));
  assert.ok(migration.includes('alter table public.trip_notifications enable row level security'));
  assert.ok(migration.includes('references public.trip_members (trip_id, user_id)'));
  assert.ok(migration.includes('on delete cascade'));
  assert.ok(migration.includes('create policy trip_notifications_select_recipient'));
  assert.ok(migration.includes('create policy notification_preferences_select_own'));
});

test('reminders are per-member, de-duplicated and checked on return or while the app is open', () => {
  assert.ok(migration.includes('unique (recipient_id, reminder_key)'));
  assert.ok(migration.includes('create policy trip_notifications_insert_own_reminder'));
  assert.ok(app.includes('async function syncUpcomingReminders()'));
  assert.ok(app.includes(".in('trip_id',tripIds)"));
  assert.ok(app.includes('preferenceByTrip[trip.id]'));
  assert.ok(app.includes("error.code!=='23505'"));
  assert.ok(app.includes("document.addEventListener('visibilitychange'"));
  assert.ok(app.includes('},15*60*1000)'));
  assert.ok(app.includes('reminder_days_before'));
});

test('rescheduling and cancelling scheduled items removes stale reminder rows', () => {
  assert.ok(reminderCleanup.includes("new.action in ('updated','removed')"));
  assert.ok(reminderCleanup.includes("reminder_key like ('itinerary:' || new.entity_id::text || ':%')"));
  assert.ok(reminderCleanup.includes("reminder_key like ('reservation:' || new.entity_id::text || ':%')"));
  assert.ok(reminderCleanup.includes('after update of start_date on public.trips'));
  assert.ok(reminderCleanup.includes('old.start_date is distinct from new.start_date'));
  assert.ok(reminderCleanup.includes("revoke all on function private.clear_changed_trip_start_reminders() from public, anon, authenticated;"));
});

test('notification preferences support trip mute, categories and configurable reminder lead time', () => {
  for (const key of ['muted','plans','reservations','expenses','checklists','polls','comments','repayments','reminders','reminder_days_before']) {
    assert.ok(migration.includes(key), 'Missing preference column: '+key);
  }
  assert.ok(app.includes('function saveNotificationPreferences(form)'));
  assert.ok(app.includes('function notificationPreferenceLabel(key)'));
  assert.ok(app.includes('function openNotification(id)'));
});
