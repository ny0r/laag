import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [app, migration, columnGrants, fkIndexes, initialSchema, ownership, packageSource, storageDeletion, photoSchema] = await Promise.all([
  read('../index.html'),
  read('../supabase/migrations/20261223225324_v2_2_strict_viewer_read_only.sql'),
  read('../supabase/migrations/20261223225332_v2_2_least_privilege_update_columns.sql'),
  read('../supabase/migrations/20261223225336_v2_2_notification_fk_indexes.sql'),
  read('../supabase/migrations/20261222005959_initial_lakbay_schema.sql'),
  read('../supabase/migrations/20261222223226_v2_0_ownership_transfer.sql'),
  read('../package.json'),
  read('../supabase/migrations/20261222031706_prepare_trip_deletion_and_block_new_uploads.sql'),
  read('../supabase/migrations/20261222071348_v1_6_trip_photos.sql')
]);
const flat = source => source.replace(/\s+/g, ' ').toLowerCase();

function policy(source, name) {
  const match = source.match(new RegExp('create policy "?'+name+'"?[\\s\\S]*?;','i'));
  assert.ok(match, 'Missing policy definition: '+name);
  return flat(match[0]);
}

test('the client role matrix keeps owners and editors writable and viewers read-only', () => {
  assert.match(app, /const canEdit = \(\) => !state\.trip\?\.archived_at && \['owner','editor'\]\.includes\(state\.role\);/);
  assert.match(app, /const isOwner = \(\) => !state\.trip\?\.archived_at && state\.role === 'owner';/);
  assert.match(policy(initialSchema,'itinerary_editor_insert'), /private\.can_edit_trip/);
  assert.match(policy(initialSchema,'expenses_editor_insert'), /private\.can_edit_trip/);
  assert.match(policy(initialSchema,'polls_editor_insert'), /private\.can_edit_trip/);
  assert.match(policy(ownership,'owner_change_members'), /role in \('editor', 'viewer'\)/);
});

test('viewers retain read access to comments and poll results', () => {
  assert.match(policy(initialSchema,'comments_member_read'), /private\.is_trip_member/);
  assert.match(policy(initialSchema,'votes_member_read'), /private\.is_trip_member/);
  assert.match(policy(initialSchema,'polls_member_read'), /private\.is_trip_member/);
  assert.match(policy(initialSchema,'members_read_trip'), /private\.is_trip_member/);
});

test('comment insert, edit and delete require owner/editor access at the database layer', () => {
  for (const name of [
    'comments_editor_add',
    'comments_author_or_owner_update',
    'comments_author_or_owner_delete'
  ]) {
    assert.match(policy(migration,name), /private\.can_edit_trip/);
    assert.match(policy(migration,name), /archived_at is null/);
    assert.match(policy(migration,name), /deletion_started_at is null/);
  }
  assert.match(policy(migration,'comments_editor_add'), /author_id = \(select auth\.uid\(\)\)/);
  assert.match(policy(migration,'comments_author_or_owner_update'), /author_id = \(select auth\.uid\(\)\)/);
  assert.match(policy(migration,'comments_author_or_owner_update'), /private\.is_trip_owner/);
});

test('poll voting, vote changes and vote removal require owner/editor access', () => {
  for (const name of ['editors_vote_self','editors_change_own_vote','editors_remove_own_vote']) {
    const definition = policy(migration,name);
    assert.match(definition, /private\.can_edit_trip/);
    assert.match(definition, /p\.is_closed = false/);
    assert.match(definition, /archived_at is null/);
    assert.match(definition, /deletion_started_at is null/);
    assert.match(definition, /user_id = \(select auth\.uid\(\)\)/);
  }
});

test('the UI hides comment and vote controls from viewers and guards direct handlers', () => {
  assert.match(app, /You have view-only access\. Owners and editors can post trip notes\./);
  assert.match(app, /!state\.trip\?\.archived_at&&canEdit\(\)&&\(c\.author_id===state\.user\.id\|\|isOwner\(\)\)/);
  assert.match(app, /!p\.is_closed&&!state\.trip\?\.archived_at&&canEdit\(\)/);
  assert.match(app, /if\(!canEdit\(\)\|\|!state\.trip\|\|!state\.user\|\|form\.dataset\.submitting==='true'\)return;/);
  assert.match(app, /if\(!canEdit\(\)\|\|state\.trip\?\.archived_at\|\|button\.dataset\.voting==='true'\)return;/);
});

test('owner-only actions remain owner-gated', () => {
  assert.match(policy(initialSchema,'owner_create_invites'), /private\.is_trip_owner/);
  assert.match(policy(initialSchema,'owner_delete_invites'), /private\.is_trip_owner/);
  assert.match(policy(initialSchema,'trips_owner_update'), /private\.is_trip_owner/);
  assert.match(policy(ownership,'owner_remove_members'), /private\.is_trip_owner/);
  assert.match(ownership, /private\.transfer_trip_ownership[\s\S]*?only the current trip owner/i);
});

test('the public trip deletion RPC is an invoker wrapper around an owner-checked private definer', () => {
  assert.ok(migration.includes('create or replace function private.delete_trip(p_trip_id uuid)'));
  const privateDelete = migration.slice(
    migration.indexOf('create or replace function private.delete_trip'),
    migration.indexOf('create or replace function public.delete_trip')
  );
  assert.match(privateDelete, /security definer/);
  assert.match(privateDelete, /set search_path = ''/);
  assert.ok(privateDelete.includes('auth.uid()'));
  assert.ok(privateDelete.includes('t.owner_id = v_caller'));
  assert.ok(privateDelete.includes('t.deletion_started_at is not null'));
  assert.ok(privateDelete.includes('revoke all on function private.delete_trip(uuid) from public, anon'));
  const publicDelete = migration.slice(migration.indexOf('create or replace function public.delete_trip'));
  assert.match(publicDelete, /security invoker/);
  assert.ok(publicDelete.includes('select private.delete_trip(p_trip_id)'));
  assert.doesNotMatch(publicDelete, /security definer/);
});

test('anonymous API grants and RLS-bypassing table grants are revoked', () => {
  const sql = flat(migration);
  assert.match(sql, /revoke all privileges on all tables in schema public from anon/);
  assert.match(sql, /revoke all privileges on all sequences in schema public from anon/);
  assert.match(sql, /revoke execute on all functions in schema public from anon/);
  assert.match(sql, /revoke truncate, references, trigger on all tables in schema public from authenticated/);
  assert.match(sql, /alter default privileges for role postgres in schema public revoke all on tables from anon/);
  assert.match(sql, /alter default privileges for role postgres in schema public revoke execute on functions from anon/);
  assert.match(sql, /revoke truncate, references, trigger on tables from authenticated/);
});


test('authenticated UPDATE grants are limited to fields used by the app and its invoker RPCs', () => {
  const sql = flat(columnGrants);
  assert.ok(sql.includes('revoke update on table public.itinerary_items, public.checklist_items, public.expenses, public.expense_splits, public.polls, public.poll_options, public.poll_votes, public.reservations, public.settlements, public.trip_comments, public.trip_invites, public.profiles from authenticated'));

  const allowed = {
    itinerary_items: ['title','activity_date','start_time','end_time','location','category','cost','notes','updated_at'],
    checklist_items: ['title','list_name','assigned_to','due_date','is_done','updated_at'],
    expenses: ['title','amount','category','paid_by_user_id','expense_date','notes'],
    expense_splits: ['share_amount'],
    polls: ['question','is_closed'],
    poll_options: ['label'],
    poll_votes: ['poll_id','option_id','user_id'],
    reservations: ['title','reservation_type','status','provider','confirmation_code','start_at','end_at','amount','location','notes'],
    settlements: ['from_user_id','to_user_id','amount','settled_at'],
    trip_comments: ['body']
  };

  for (const [table, columns] of Object.entries(allowed)) {
    const clause = 'on table public.'+table+' to authenticated';
    const clauseIndex = sql.indexOf(clause);
    assert.ok(clauseIndex >= 0, 'Missing restricted UPDATE grant for '+table);
    const grantStart = sql.lastIndexOf('grant update (', clauseIndex);
    assert.ok(grantStart >= 0, 'Missing UPDATE column list for '+table);
    const columnsStart = grantStart + 'grant update ('.length;
    const columnsEnd = sql.indexOf(')', columnsStart);
    const actual = sql.slice(columnsStart, columnsEnd).trim().split(',').map(column => column.trim());
    assert.deepEqual(actual, columns, 'Unexpected UPDATE columns for '+table);
  }

  for (const table of ['trip_invites','profiles']) {
    assert.ok(!sql.includes('on table public.'+table+' to authenticated'));
  }
  assert.ok(app.includes("db.from('poll_votes').upsert({poll_id:button.dataset.vote,option_id:button.dataset.option,user_id:userId}"));
  assert.ok(app.includes("db.rpc('update_expense_with_equal_splits'"));
  assert.ok(app.includes("db.rpc('update_poll_with_options'"));
});


test('private Storage policies allow member reads and restrict uploads/deletes to editors', () => {
  const bucketStart = initialSchema.indexOf("insert into storage.buckets");
  const bucketEnd = initialSchema.indexOf('create policy "trip_files_member_read"', bucketStart);
  assert.ok(bucketStart >= 0 && bucketEnd > bucketStart, 'Missing private trip-files bucket configuration');
  const bucket = flat(initialSchema.slice(bucketStart, bucketEnd));
  assert.match(bucket, /values \('trip-files', 'trip-files', false,/);

  const memberRead = policy(initialSchema, 'trip_files_member_read');
  assert.match(memberRead, /for select to authenticated/);
  assert.match(memberRead, /private\.is_trip_member/);

  const editorUpload = policy(storageDeletion, 'trip_files_editor_upload');
  assert.match(editorUpload, /for insert to authenticated/);
  assert.match(editorUpload, /private\.can_edit_trip/);
  assert.match(editorUpload, /deletion_started_at is null/);

  const editorDelete = policy(initialSchema, 'trip_files_editor_delete');
  assert.match(editorDelete, /for delete to authenticated/);
  assert.match(editorDelete, /private\.can_edit_trip/);

  assert.match(policy(photoSchema, 'trip_photos_member_read'), /private\.is_trip_member/);
  assert.match(policy(photoSchema, 'trip_photos_editor_insert'), /private\.can_edit_trip/);
  assert.match(policy(photoSchema, 'trip_photos_editor_delete'), /private\.can_edit_trip/);
});

test('V2.2 adds indexes for notification and archive foreign keys', () => {
  const sql = flat(fkIndexes);
  assert.ok(sql.includes('create index if not exists trip_notifications_activity_event_id_idx on public.trip_notifications (activity_event_id);'));
  assert.ok(sql.includes('create index if not exists trip_notifications_trip_recipient_idx on public.trip_notifications (trip_id, recipient_id);'));
  assert.ok(sql.includes('create index if not exists trips_archived_by_idx on public.trips (archived_by);'));
  assert.doesNotMatch(sql, /drop index|drop table|delete from/);
});

test('workspace loading provides a retry path and connectivity status', () => {
  assert.match(app, /function renderWorkspaceLoadError\(tripId,\{silent=false\}=\{\}\)/);
  assert.match(app, /id="retryWorkspaceLoad"/);
  assert.match(app, /async function loadTripData\(options=\{\}\)/);
  assert.match(app, /window\.addEventListener\('offline'/);
  assert.match(app, /window\.addEventListener\('online'/);
});

test('comment and poll submissions are protected against repeated clicks', () => {
  assert.match(app, /form\.dataset\.submitting='true';setBusy\(button,true,'Sending…'\)/);
  assert.match(app, /button\.dataset\.voting='true';setBusy\(button,true,'Saving…'\)/);
  assert.match(app, /finally\{[\s\S]*?form\.dataset\.submitting='false'/);
});

test('drafts remain account/trip scoped and are checkpointed before navigation', () => {
  assert.match(app, /function localDraftId\(userId,tripId,formId\).*encodeURIComponent\(userId\).*encodeURIComponent\(tripId\)/);
  assert.match(app, /await savePendingLocalDrafts\(\);\s+tripLoadSequence\+\+;\s+state\.trip = next/);
  assert.match(app, /await savePendingLocalDrafts\(\);\s*const \{error\}=await db\.auth\.signOut\(\)/);
  assert.match(app, /localDraftContext\(form\)\?\.userId!==context\.userId/);
  assert.match(app, /localDraftContext\(form\)\?\.tripId!==context\.tripId/);
});

test('the V2.2 permission and reliability regression suite is part of CI', () => {
  const pkg = JSON.parse(packageSource);
  assert.equal(pkg.version, '2.2.0');
  assert.match(pkg.scripts['test:security'], /tests\/v2-2-security-reliability\.test\.js/);
});
